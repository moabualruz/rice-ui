import * as stylex from '@stylexjs/stylex';
import { Fragment, useEffect, useMemo, useState } from 'react';

import { color, space, font, text } from '../tokens/tokens.stylex';
import { isDone, type Item } from '../lib/api';
import { useLoad } from '../lib/useLoad';

// Shared list-screen table for every Item[]-returning op (frontier, entity kinds, failures, incidents,
// adapters, releases). One component, injectable loader, so each screen is a one-liner (DRY, ADR-0004).
// Follows docs/design/od/unified/DESIGN.md section 3: status is shape + colour + word (colour is never
// the only cue), rows sort by status, then priority, then Unblocks, with a legend, a status filter, and keyboard use
// (arrows move, Enter opens). A new `load` (a live refresh) refetches in place, keeping the rows, the
// filter and the keyboard row; the caller remounts it (key) when the view or scope changes. With
// groupByRepository (workspace scope, DESIGN.md "Scope") rows are grouped under one header per
// Repository, unowned rows last. Styles reference design tokens only (ADR-0002).
const styles = stylex.create({
  table: {
    fontFamily: font.sans,
    fontSize: text.bodySmSize,
    borderCollapse: 'collapse',
    width: '100%',
    color: color.fg,
    // Keyboard users see where they are: the focus ring shows on keyboard focus, not on click.
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineColor: color.accent,
    outlineOffset: '2px',
  },
  th: {
    textAlign: 'left',
    fontWeight: text.weightMedium,
    color: color.muted,
    paddingBlock: space.s2,
    paddingInline: space.s3,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: color.line,
  },
  cell: {
    paddingBlock: space.s2,
    paddingInline: space.s3,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: color.line,
  },
  id: { display: 'block', color: color.muted, fontFamily: font.mono, fontSize: text.bodySmSize },
  num: { textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
  bad: { color: color.danger },
  good: { color: color.success },
  zero: { color: color.muted },
  empty: { color: color.muted, paddingBlock: space.s3 },
  group: {
    textAlign: 'left',
    fontWeight: text.weightSemibold,
    paddingBlock: space.s2,
    paddingInline: space.s3,
    backgroundColor: color.bgSubtle,
  },
  clickable: { cursor: 'pointer', backgroundColor: { default: 'transparent', ':hover': color.bgSubtle } },
  active: { backgroundColor: color.bgSubtle },
  bar: { display: 'flex', gap: space.s2, alignItems: 'center', flexWrap: 'wrap', marginBottom: space.s3 },
  seg: {
    fontFamily: font.sans,
    fontSize: text.bodySmSize,
    paddingBlock: space.s1,
    paddingInline: space.s3,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: color.line,
    borderRadius: '999px',
    backgroundColor: 'transparent',
    color: color.fg,
    cursor: 'pointer',
  },
  segOn: { backgroundColor: color.accent, color: color.onAccent, borderColor: color.accent },
  legend: { color: color.muted, fontSize: text.bodySmSize, marginInlineStart: 'auto' },
  ready: { color: color.success },
  progress: { color: color.info },
  review: { color: color.warn },
  blocked: { color: color.danger },
  done: { color: color.muted },
  p0: { color: color.danger, borderWidth: '1px', borderStyle: 'solid', borderColor: color.danger, borderRadius: '4px', paddingInline: space.s1 },
});

// priorityRank orders P0 first; an item with no priority sorts after every labelled one.
const priorityRank = (p?: string) => (p && /^P[0-3]$/.test(p) ? Number(p[1]) : 9);

// age renders whole days since createdAt ("" when unknown).
function age(createdAt: string | undefined, now: number): string {
  const t = createdAt ? Date.parse(createdAt) : NaN;
  if (Number.isNaN(t)) return '';
  return `${Math.max(0, Math.floor((now - t) / 86_400_000))}d`;
}

type Tone = 'ready' | 'progress' | 'review' | 'blocked' | 'done';
export type Status = { word: string; mark: string; tone: Tone; rank: number };

// statusOf maps an item onto the design's status set. The mark shape differs per status so the state
// reads without colour: circle ready, half circle in progress, diamond in review, square blocked.
// Fleet and people kinds have their own state words (Machine up/down/stale/unknown, Runner
// idle/busy/offline/stopped, Person active); reading them as work ("Ready", "In progress")
// contradicted the fleet strip.
const FLEET_STATUS: Record<string, Status> = {
  up: { word: 'Up', mark: '●', tone: 'ready', rank: 0 },
  idle: { word: 'Idle', mark: '●', tone: 'ready', rank: 0 },
  busy: { word: 'Busy', mark: '◐', tone: 'progress', rank: 1 },
  unknown: { word: 'Unknown', mark: '◆', tone: 'review', rank: 2 },
  down: { word: 'Down', mark: '■', tone: 'blocked', rank: 3 },
  stale: { word: 'Stale', mark: '■', tone: 'blocked', rank: 3 },
  offline: { word: 'Offline', mark: '■', tone: 'blocked', rank: 3 },
  // A runner the manager keeps off on purpose: not a fault, so it reads as settled, not blocked.
  stopped: { word: 'Stopped', mark: '○', tone: 'done', rank: 4 },
};

// Incidents follow their response lifecycle (ADR-0017): an open one needs a responder and sorts first,
// then acknowledged, mitigated; resolved and postmortem are done.
const INCIDENT_STATUS: Record<string, Status> = {
  open: { word: 'Open', mark: '■', tone: 'blocked', rank: 0 },
  acknowledged: { word: 'Acknowledged', mark: '◐', tone: 'progress', rank: 1 },
  mitigated: { word: 'Mitigated', mark: '◆', tone: 'review', rank: 2 },
  postmortem: { word: 'Postmortem', mark: '○', tone: 'done', rank: 4 },
};

const CI_KINDS = new Set(['Pipeline', 'Job']);

export function statusOf(it: Item): Status {
  const s = it.status.toLowerCase();
  if (it.kind === 'Incident' && INCIDENT_STATUS[s]) return INCIDENT_STATUS[s];
  if (FLEET_STATUS[s]) return FLEET_STATUS[s];
  if (it.kind === 'Person' && s === 'active') return { word: 'Active', mark: '●', tone: 'ready', rank: 0 };
  // CI kinds follow the neutral CI lifecycle (open = running, resolved = passed, failed).
  if (CI_KINDS.has(it.kind) && s === 'open') return { word: 'Running', mark: '◐', tone: 'progress', rank: 1 };
  if (CI_KINDS.has(it.kind) && s === 'resolved') return { word: 'Passed', mark: '○', tone: 'done', rank: 4 };
  if (isDone(s)) return { word: 'Done', mark: '○', tone: 'done', rank: 4 };
  if (s.includes('progress') || s === 'active') return { word: 'In progress', mark: '◐', tone: 'progress', rank: 1 };
  if (s.includes('review')) return { word: 'In review', mark: '◆', tone: 'review', rank: 2 };
  if (s === 'failed') return { word: 'Failing', mark: '■', tone: 'blocked', rank: 3 };
  if (s === 'blocked' || it.blockedBy > 0) return { word: 'Blocked', mark: '■', tone: 'blocked', rank: 3 };
  return { word: 'Ready', mark: '●', tone: 'ready', rank: 0 };
}

export function ItemView({
  load,
  empty = 'Nothing here.',
  onSelect,
  initialFilter = null,
  onFilterChange,
  now = Date.now(),
  groupByRepository = false,
}: {
  load: () => Promise<Item[]>;
  empty?: string;
  onSelect?: (it: Item) => void;
  // initialFilter presets the status filter (a saved view's status word); onFilterChange reports every
  // change so the open list can be saved as a view.
  initialFilter?: string | null;
  onFilterChange?: (filter: string | null) => void;
  now?: number;
  groupByRepository?: boolean;
}) {
  // keep: a live refetch (a new load) keeps the rows on screen; App keys ItemView on view and scope, so
  // moving to another list starts fresh.
  const { data: items, error } = useLoad(load, [load], true);
  const [filter, setFilterState] = useState<string | null>(initialFilter);
  const [active, setActive] = useState(-1);
  const setFilter = (f: string | null) => {
    setFilterState(f);
    onFilterChange?.(f);
  };

  // The filter starts from initialFilter and is reported once; a refetch (new load, e.g. a live change
  // event) keeps what the user picked. A new list resets it because App keys ItemView on the nav entry.
  useEffect(() => {
    setFilterState(initialFilter);
    onFilterChange?.(initialFilter);
    // onFilterChange is a report callback, not an input: re-running on its identity would reset the filter.
  }, [initialFilter]);

  const sorted = useMemo(
    () =>
      (items ?? [])
        .map((it) => ({ it, st: statusOf(it) }))
        .sort(
          (a, b) =>
            a.st.rank - b.st.rank || priorityRank(a.it.priority) - priorityRank(b.it.priority) || b.it.unblocks - a.it.unblocks,
        ),
    [items],
  );
  const words = useMemo(() => [...new Set(sorted.map((r) => r.st.word))], [sorted]);
  const filtered = filter ? sorted.filter((r) => r.st.word === filter) : sorted;
  // Grouping keeps the sort order inside each Repository (a stable sort by repo, unowned last).
  const rows = groupByRepository
    ? [...filtered].sort(
        (a, b) =>
          Number(!a.it.repository) - Number(!b.it.repository) || (a.it.repository ?? '').localeCompare(b.it.repository ?? ''),
      )
    : filtered;

  if (error) return <p role="alert">{error}</p>;
  if (items === null) return <p {...stylex.props(styles.empty)}>Loading...</p>;
  if (items.length === 0) return <p {...stylex.props(styles.empty)}>{empty}</p>;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, rows.length - 1));
    else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0));
    else if (e.key === 'Enter' && active >= 0 && rows[active]) onSelect?.(rows[active].it);
    else return;
    e.preventDefault();
  };

  return (
    <div>
      <div {...stylex.props(styles.bar)} role="toolbar" aria-label="Status filter">
        <button aria-pressed={filter === null} {...stylex.props(styles.seg, filter === null && styles.segOn)} onClick={() => setFilter(null)}>
          All
        </button>
        {words.map((w) => (
          <button key={w} aria-pressed={filter === w} {...stylex.props(styles.seg, filter === w && styles.segOn)} onClick={() => setFilter(w)}>
            {w}
          </button>
        ))}
        <span {...stylex.props(styles.legend)}>● ready ◐ in progress ◆ in review ■ blocked · Blockers: open items it waits on · Unblocks: items freed when done</span>
      </div>
      {rows.length === 0 ? (
        <p {...stylex.props(styles.empty)}>
          No rows match this filter.{' '}
          <button {...stylex.props(styles.seg)} onClick={() => setFilter(null)}>
            Reset
          </button>
        </p>
      ) : (
        <table {...stylex.props(styles.table)} tabIndex={0} onKeyDown={onKeyDown} aria-label="Items">
          <thead>
            <tr>
              <th {...stylex.props(styles.th)}>Kind</th>
              <th {...stylex.props(styles.th)}>Item</th>
              <th {...stylex.props(styles.th)}>Status</th>
              <th {...stylex.props(styles.th, styles.num)}>Blockers</th>
              <th {...stylex.props(styles.th, styles.num)}>Unblocks</th>
              <th {...stylex.props(styles.th)}>Priority</th>
              <th {...stylex.props(styles.th)}>Assignee</th>
              <th {...stylex.props(styles.th, styles.num)}>Age</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ it, st }, i) => (
              <Fragment key={it.id}>
                {groupByRepository && (i === 0 || rows[i - 1].it.repository !== it.repository) && (
                  <tr>
                    <th scope="rowgroup" colSpan={8} {...stylex.props(styles.group)}>
                      {it.repository ?? 'No Repository'}
                    </th>
                  </tr>
                )}
                <tr
                  aria-selected={i === active}
                  {...stylex.props(onSelect && styles.clickable, i === active && styles.active)}
                  onClick={onSelect ? () => onSelect(it) : undefined}
                >
                  <td {...stylex.props(styles.cell)}>{it.kind}</td>
                  <td {...stylex.props(styles.cell)}>
                    <span data-testid="item-title">{it.title}</span>
                    <span {...stylex.props(styles.id)}>
                      {it.id}
                      {it.repository ? ` · ${it.repository}` : ''}
                    </span>
                  </td>
                  <td {...stylex.props(styles.cell)}>
                    <span aria-hidden="true" {...stylex.props(styles[st.tone])}>
                      {st.mark}
                    </span>{' '}
                    {st.word}
                  </td>
                  <td {...stylex.props(styles.cell, styles.num, it.blockedBy > 0 ? styles.bad : styles.zero)}>{it.blockedBy}</td>
                  <td {...stylex.props(styles.cell, styles.num, it.unblocks > 0 ? styles.good : styles.zero)}>{it.unblocks}</td>
                  <td {...stylex.props(styles.cell)}>
                    {it.priority && <span {...stylex.props(it.priority === 'P0' && styles.p0)}>{it.priority}</span>}
                  </td>
                  <td {...stylex.props(styles.cell)}>{it.assignee ?? ''}</td>
                  <td {...stylex.props(styles.cell, styles.num)}>{age(it.createdAt, now)}</td>
                </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
