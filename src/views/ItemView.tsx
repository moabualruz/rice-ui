import * as stylex from '@stylexjs/stylex';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type DependencyList } from 'react';

import { t } from '../tokens/tokens.stylex';
import { bp } from '../ui/media.stylex';
import { grab as grabTop, type Item } from '../lib/api';
import { ageDays, priorityRank, shortId, statusOf, type Status } from '../lib/status';
import { useLoad } from '../lib/useLoad';
import { useTimeLabelClock } from './useMetricFreshnessClock';
import { useMedia } from '../lib/useMedia';
import { Icon, kindIcon } from '../ui/Icon';
import { Button, Empty, Failed, Hints, Kbd, Legend, LegendItem, LegendTitle, Pri, Seg, Skeleton, Status as StatusMark, ViewHead, Who, x } from '../ui/kit';

// ItemView is the shared list screen for every Item[]-returning op (the Ready frontier, entity kinds,
// failures, incidents, adapters, releases): one component with an injectable loader, so each screen is
// a one-liner (DRY, ADR-0004). It follows docs/design/od/unified/DESIGN.md section 3: the head with a
// summary (and on the frontier Grab next ready), the status segments with counts, the kind filter, the
// legend, then the sticky-headed table in the design's column order (KIND, ITEM, STATUS, PRIORITY,
// BLOCKERS, UNBLOCKS, ASSIGNEE, AGE), rows grouped by Repository at workspace scopes, and the keyboard
// hints. Rows sort by status, then priority, then Unblocks; a header click sorts by that column.

const s = stylex.create({
  toolbar: { display: 'flex', alignItems: 'center', gap: t.sp6, flexWrap: 'wrap', marginBottom: t.sp5 },
  sw: {
    display: 'inline-grid',
    placeItems: 'center',
    minWidth: '18px',
    height: '18px',
    paddingInline: '4px',
    borderRadius: t.rXs,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    fontSize: t.fs1,
  },
  wrap: { marginTop: t.sp5 },
  table: { width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' },
  th: {
    position: 'sticky',
    top: 0,
    zIndex: 1,
    backgroundColor: t.bg,
    textAlign: 'start',
    padding: 0,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: t.borderStrong,
  },
  thBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: t.sp2,
    width: '100%',
    height: '34px',
    paddingBlock: 0,
    paddingInline: t.sp4,
    borderWidth: 0,
    backgroundColor: 'transparent',
    fontFamily: 'inherit',
    fontSize: t.fs1,
    letterSpacing: t.trackCaps,
    textTransform: 'uppercase',
    fontWeight: t.fwEmph,
    color: { default: t.fg3, [bp.hover]: { default: t.fg3, ':hover': t.fg } },
    whiteSpace: 'nowrap',
    cursor: 'pointer',
  },
  thR: { justifyContent: 'flex-end' },
  thOn: { color: t.fg },
  sortIcon: { transform: 'rotate(90deg)', display: 'none' },
  sortOn: { display: 'block' },
  sortDesc: { transform: 'rotate(-90deg)' },
  // On phones the Status column is 44px and shows marks only, so its header word would run into
  // BLOCKERS: it goes visually (font-size 0 keeps it for screen readers), as the cells' words do.
  markOnly: { fontSize: { default: null, [bp.small]: 0 } },
  td: {
    padding: t.sp4,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: t.border,
    verticalAlign: 'middle',
    // Contains the visually hidden labels, which would otherwise stretch the page's scroll height.
    position: 'relative',
  },
  r: { textAlign: 'end' },
  row: {
    cursor: 'pointer',
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineColor: t.focus,
    outlineOffset: '-2px',
    backgroundColor: { default: 'transparent', [bp.hover]: { default: 'transparent', ':hover': t.surface } },
  },
  rowOn: { backgroundColor: { default: t.accentSoft, [bp.hover]: { default: t.accentSoft, ':hover': t.accentSoft } } },
  colW: (w: string, sm: string) => ({ width: { default: w, [bp.small]: sm } }),
  // On phones Kind and Status show their marks only; the word stays for assistive tech.
  phoneHide: {
    position: { default: null, [bp.small]: 'absolute' },
    width: { default: null, [bp.small]: '1px' },
    height: { default: null, [bp.small]: '1px' },
    overflow: { default: null, [bp.small]: 'hidden' },
    clip: { default: null, [bp.small]: 'rect(0 0 0 0)' },
  },
  hideMd: { display: { default: null, [bp.hideMd]: 'none' } },
  hideSm: { display: { default: null, [bp.small]: 'none' } },
  kind: { display: 'inline-flex', alignItems: 'center', gap: t.sp3, fontSize: t.fs1, color: t.fg2, whiteSpace: 'nowrap', minWidth: 0, maxWidth: '100%' },
  kindIcon: { color: t.fg3 },
  t1: {
    fontWeight: t.fwEmph,
    color: t.fg,
    lineHeight: t.lhSnug,
    display: '-webkit-box',
    WebkitLineClamp: 2,
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden',
  },
  t2: { fontSize: t.fs1, color: t.fg3, marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  numCell: { fontWeight: t.fwAnnounce, fontSize: t.fs2, lineHeight: 1, fontVariantNumeric: 'tabular-nums' },
  zero: { color: t.fg3, fontWeight: t.fwRead },
  bad: { color: t.danger },
  good: { color: t.fg },
  age: { color: t.fg3, fontSize: t.fs1, fontVariantNumeric: 'tabular-nums' },
  grp: {
    textAlign: 'start',
    paddingTop: t.sp7,
    paddingBottom: t.sp3,
    paddingInline: t.sp4,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: t.border,
    fontWeight: t.fwRead,
  },
  grpIn: { display: 'flex', alignItems: 'center', gap: t.sp4, fontSize: t.fs2, fontWeight: t.fwAnnounce, color: t.fg },
  act: { display: 'flex', gap: t.sp4, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' },
  msg: { color: t.danger, fontSize: t.fs1, margin: 0, flexBasis: '100%', textAlign: 'end' },
});

// The design's status segments, always shown on work lists (with a zero count when empty).
const WORK_WORDS = ['Ready', 'In progress', 'In review', 'Blocked'];
const WORK_KINDS = new Set(['Ready', 'In progress', 'In review', 'Blocked', 'Done', 'Claimed']);

type Col = 'kind' | 'item' | 'status' | 'priority' | 'blockers' | 'unblocks' | 'assignee' | 'age';
// The design's columns (control-plane.html colgroup): width in px (ITEM takes the rest), the width on
// phones (600px and under, where Kind and Status show their marks only), right-aligned, and the rule
// that hides the column: hide-md (Assignee, Age) at 1100px and under and beside the standing drawer
// (1440 to 1799px), hide-sm (Priority, Unblocks) on phones.
const COLS: [Col, string, number | null, number | null, boolean, 'md' | 'sm' | null][] = [
  ['kind', 'Kind', 132, 44, false, null],
  ['item', 'Item', null, null, false, null],
  ['status', 'Status', 124, 44, false, null],
  ['priority', 'Priority', 78, 78, false, 'sm'],
  ['blockers', 'Blockers', 92, 56, true, null],
  ['unblocks', 'Unblocks', 92, 92, true, 'sm'],
  ['assignee', 'Assignee', 150, 150, false, 'md'],
  ['age', 'Age', 60, 60, true, 'md'],
];
const px = (n: number | null) => `${n}px`;

type Row = { it: Item; st: Status };
const byCol: Record<Col, (a: Row, b: Row) => number> = {
  kind: (a, b) => a.it.kind.localeCompare(b.it.kind),
  item: (a, b) => a.it.title.localeCompare(b.it.title),
  status: (a, b) => a.st.rank - b.st.rank,
  priority: (a, b) => priorityRank(a.it.priority) - priorityRank(b.it.priority),
  blockers: (a, b) => a.it.blockedBy - b.it.blockedBy,
  unblocks: (a, b) => a.it.unblocks - b.it.unblocks,
  // Unassigned rows sort after every name (localeCompare puts punctuation such as ~ first).
  assignee: (a, b) => Number(!a.it.assignee) - Number(!b.it.assignee) || (a.it.assignee ?? '').localeCompare(b.it.assignee ?? ''),
  age: (a, b) => (Date.parse(b.it.createdAt ?? '') || 0) - (Date.parse(a.it.createdAt ?? '') || 0),
};
const designOrder = (a: Row, b: Row) => a.st.rank - b.st.rank || priorityRank(a.it.priority) - priorityRank(b.it.priority) || b.it.unblocks - a.it.unblocks;

// The person grabbing work when the server names nobody (solo mode with no configured owner): asked
// once and kept. Otherwise /api/whoami names the caller and the server attributes the claim itself.
const ME_KEY = 'rice.me';

export function ItemView({
  load,
  title = 'Items',
  scopeTitle = 'All workspaces',
  empty = 'Nothing here',
  selectedId,
  onSelect,
  initialFilter = null,
  onFilterChange,
  now: nowOverride,
  groupByRepository = false,
  frontier = false,
  autoSelect = false,
  scope = '',
  queryDeps = [load, scope],
  me: known = '',
  grab: grabNext = grabTop,
  actions,
  kindFacets = false,
  selectFirst = false,
}: {
  load: () => Promise<Item[]>;
  title?: string;
  scopeTitle?: string;
  empty?: string;
  selectedId?: string;
  // onSelect picks a row for the drawer; show is false for the standing selection at 1440px and wider.
  onSelect?: (it: Item, show?: boolean) => void;
  // initialFilter presets the status filter (a saved view's status word); onFilterChange reports every
  // change so the open list can be saved as a view.
  initialFilter?: string | null;
  onFilterChange?: (filter: string | null) => void;
  now?: number;
  groupByRepository?: boolean;
  frontier?: boolean;
  autoSelect?: boolean;
  scope?: string;
  // Semantic list identity when live refreshes recreate load; changing it clears retained rows.
  queryDeps?: DependencyList;
  // me is the caller /api/whoami names; empty asks once who is grabbing.
  me?: string;
  grab?: (scope: string, claimer: string) => Promise<{ item: Item }>;
  // actions are the view's own head actions (New item, Declare incident), beside Grab on the frontier.
  actions?: React.ReactNode;
  // kindFacets shows the kind filter as segments with a count per kind (the search results page).
  kindFacets?: boolean;
  // selectFirst: when the rows arrive, a selection that is not one of them gives way to the first row (a
  // new search's top hit, not the packet left over from the previous view). Later picks are kept.
  selectFirst?: boolean;
}) {
  const [rev, setRev] = useState(0);
  // Keep rows during refreshes; the caller's query identity clears them when the list changes.
  const { data: items, error } = useLoad(load, [load, rev], true, queryDeps);
  const now = useTimeLabelClock(items?.map((item) => item.createdAt) ?? [], nowOverride);
  const [filter, setFilterState] = useState<string | null>(initialFilter);
  const [kind, setKind] = useState('all');
  const [sort, setSort] = useState<{ col: Col; desc: boolean } | null>(null);
  const [typed, setMe] = useState(() => localStorage.getItem(ME_KEY) ?? '');
  const me = known || typed;
  const [asking, setAsking] = useState(false);
  const [grabErr, setGrabErr] = useState<string | null>(null);
  const body = useRef<HTMLTableSectionElement>(null);
  const md = useMedia('(max-width: 1100px), (min-width: 1440px) and (max-width: 1799px)');
  const sm = useMedia('(max-width: 600px)');
  const setFilter = (f: string | null) => {
    setFilterState(f);
    onFilterChange?.(f);
  };

  // The filter starts from initialFilter and is reported once; a refetch keeps what the user picked.
  useEffect(() => {
    setFilterState(initialFilter);
    onFilterChange?.(initialFilter);
    // onFilterChange is a report callback, not an input: re-running on its identity would reset the filter.
  }, [initialFilter]);

  const all = useMemo(() => (items ?? []).map((it) => ({ it, st: statusOf(it) })).sort(designOrder), [items]);
  const work = all.every((r) => WORK_KINDS.has(r.st.word));
  const words = [...new Set([...(work ? WORK_WORDS : []), ...all.map((r) => r.st.word)])];
  const kinds = [...new Set(all.map((r) => r.it.kind))].sort();
  const ofKind = all.filter((r) => kind === 'all' || (kind === 'deps' ? r.it.blockedBy > 0 : r.it.kind === kind));
  const filtered = ofKind.filter((r) => !filter || r.st.word === filter);
  const sorted = sort ? [...filtered].sort((a, b) => (sort.desc ? -1 : 1) * byCol[sort.col](a, b) || designOrder(a, b)) : filtered;
  // Grouping keeps the order inside each Repository (a stable sort by repo, unowned last). A list whose
  // rows carry no Repository at all (Projects, People) is not grouped: one "No Repository" header says
  // nothing.
  const grouped = groupByRepository && all.some((r) => r.it.repository);
  const rows = grouped
    ? [...sorted].sort((a, b) => Number(!a.it.repository) - Number(!b.it.repository) || (a.it.repository ?? '').localeCompare(b.it.repository ?? ''))
    : sorted;
  const ready = all.filter((r) => r.st.word === 'Ready');

  // The first row starts selected, as in the design: at 1440px and wider its packet fills the standing
  // drawer column; below, the overlay stays shut and the highlight marks where the arrow keys start.
  const first = rows[0]?.it;
  useLayoutEffect(() => {
    if (autoSelect && !selectedId && first) onSelect?.(first, false);
  }, [autoSelect, selectedId, first?.id]);
  useEffect(() => {
    if (selectFirst && first && !rows.some((r) => r.it.id === selectedId)) onSelect?.(first, false);
  }, [selectFirst, first?.id]);

  // Grab next ready: the server claims the top ready item in scope for the caller (POST /api/grab) and
  // the packet opens on it (DESIGN.md section 3).
  const grab = (who = me) => {
    if (!ready.length) return;
    if (!who) return setAsking(true);
    setGrabErr(null);
    grabNext(scope, known ? '' : who)
      .then((r) => {
        onSelect?.(r.item, true);
        setRev((n) => n + 1);
      })
      .catch((e) => setGrabErr(String(e).replace(/^Error: /, '')));
  };
  // G grabs from anywhere on the frontier except a text field.
  const grabRef = useRef(grab);
  grabRef.current = grab;
  useEffect(() => {
    if (!frontier) return;
    const onKey = (e: KeyboardEvent) => {
      if (/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        grabRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [frontier]);

  const sub = frontier
    ? `${ready.length} ready of ${all.length} items in ${scopeTitle}. Sorted by status, then priority, then how much each item unblocks.${groupByRepository ? ' Workspace scopes group rows by repository.' : ''}`
    : `${all.length} in ${scopeTitle}.`;
  const grabber = !frontier ? null : asking ? (
    <form
      {...stylex.props(s.act)}
      aria-label="Claim as"
      onSubmit={(e) => {
        e.preventDefault();
        const who = typed.trim();
        localStorage.setItem(ME_KEY, who);
        setAsking(false);
        grab(who);
      }}
    >
      <label>
        <span {...stylex.props(x.sr)}>Your name</span>
        <input autoFocus placeholder="Claim as (your name)" value={typed} onChange={(e) => setMe(e.target.value)} {...stylex.props(x.input)} />
      </label>
      <Button type="submit" variant="primary" disabled={!typed.trim()}>
        Grab
      </Button>
    </form>
  ) : (
    <Button variant="primary" onClick={() => grab()} disabled={ready.length === 0} title={me ? `Claims as ${me}` : undefined}>
      Grab next ready <Kbd inButton>G</Kbd>
    </Button>
  );

  const head = (
    <ViewHead
      title={title}
      sub={items ? sub : undefined}
      actions={
        (grabber || actions) && (
          <div {...stylex.props(s.act)}>
            {actions}
            {grabber}
            {grabErr && (
              <p role="alert" {...stylex.props(s.msg)}>
                {grabErr}
              </p>
            )}
          </div>
        )
      }
    />
  );
  if (error)
    return (
      <>
        {head}
        <Failed what={title.toLowerCase()} error={error} retry={() => setRev((r) => r + 1)} />
      </>
    );
  if (items === null)
    return (
      <>
        {head}
        <Skeleton label={`Loading ${title.toLowerCase()}`} />
      </>
    );
  if (items.length === 0)
    return (
      <>
        {head}
        <Empty title={empty}>Nothing in {scopeTitle} yet. Widen the scope in the tree, or check the source is syncing.</Empty>
      </>
    );

  // Arrows move the selection (and focus) row to row, Home and End jump, Enter opens the packet.
  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = rows.findIndex((r) => r.it.id === selectedId);
    const to: Record<string, number> = { ArrowDown: Math.min(i + 1, rows.length - 1), ArrowUp: Math.max(i - 1, 0), Home: 0, End: rows.length - 1 };
    if (e.key in to) {
      const r = rows[to[e.key]];
      onSelect?.(r.it, false);
      body.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(r.it.id)}"]`)?.focus();
    } else if (e.key === 'Enter' && i >= 0) onSelect?.(rows[i].it, true);
    else return;
    e.preventDefault();
  };
  const tabRow = rows.some((r) => r.it.id === selectedId) ? selectedId : rows[0]?.it.id;
  // The group row spans the columns on screen: a span past them adds phantom columns that take width.
  const span = COLS.filter(([, , , , , h]) => !(h === 'md' && md) && !(h === 'sm' && sm)).length;
  const hide = (h: 'md' | 'sm' | null) => (h === 'md' ? s.hideMd : h === 'sm' ? s.hideSm : null);

  return (
    <>
      {head}
      <div {...stylex.props(s.toolbar)}>
        <Seg
          label="Filter by status"
          value={filter ?? 'all'}
          onChange={(v) => setFilter(v === 'all' ? null : v)}
          options={[{ value: 'all', label: 'All', count: ofKind.length }, ...words.map((w) => ({ value: w, label: w, count: ofKind.filter((r) => r.st.word === w).length }))]}
        />
        {kindFacets ? (
          <Seg
            label="Filter by kind"
            value={kind}
            onChange={setKind}
            options={[{ value: 'all', label: 'All kinds', count: all.length }, ...kinds.map((k) => ({ value: k, label: k, count: all.filter((r) => r.it.kind === k).length }))]}
          />
        ) : (
          (frontier || kinds.length > 1) && (
          <select aria-label="Filter by kind" value={kind} onChange={(e) => setKind(e.target.value)} {...stylex.props(x.select)}>
            <option value="all">All kinds</option>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
            <option value="deps">Has blockers</option>
          </select>
          )
        )}
      </div>
      {work && (
        <Legend label="How to read the table">
          <LegendTitle>Status</LegendTitle>
          <LegendItem>
            <StatusMark tone="ready" word="Ready: nothing blocks it" />
          </LegendItem>
          <LegendItem>
            <StatusMark tone="progress" word="In progress" />
          </LegendItem>
          <LegendItem>
            <StatusMark tone="review" word="In review" />
          </LegendItem>
          <LegendItem>
            <StatusMark tone="blocked" word="Blocked" />
          </LegendItem>
          <LegendTitle>Counts</LegendTitle>
          <LegendItem>
            <b {...stylex.props(s.sw, s.bad)}>2</b>Blockers: open items this waits on
          </LegendItem>
          <LegendItem>
            <b {...stylex.props(s.sw, s.good)}>3</b>Unblocks: items freed when this is done
          </LegendItem>
        </Legend>
      )}
      <div {...stylex.props(s.wrap)}>
        {rows.length === 0 ? (
          <Empty
            title="Nothing matches these filters"
            action={
              <Button
                onClick={() => {
                  setFilter(null);
                  setKind('all');
                }}
              >
                Reset filters
              </Button>
            }
          >
            No {filter ? `${filter.toLowerCase()} ` : ''}items{kind !== 'all' ? ' of this kind' : ''} in {scopeTitle}. Widen the scope in the tree, or reset the filters.
          </Empty>
        ) : (
          <table {...stylex.props(s.table)} aria-label={title} onKeyDown={onKeyDown}>
            <colgroup>
              {COLS.map(([c, , w, sw, , h]) => (
                <col key={c} {...stylex.props(w !== null && s.colW(px(w), px(sw)), hide(h))} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {COLS.map(([c, label, , , right, h]) => {
                  const on = sort?.col === c;
                  return (
                    <th key={c} scope="col" aria-sort={on ? (sort.desc ? 'descending' : 'ascending') : undefined} {...stylex.props(s.th, hide(h))}>
                      <button type="button" onClick={() => setSort(on && sort.desc ? null : { col: c, desc: on })} {...stylex.props(s.thBtn, right && s.thR, on && s.thOn)}>
                        <span {...stylex.props(c === 'status' && s.markOnly)}>{label}</span>
                        <Icon name="i-chev" size={10} xstyle={[s.sortIcon, on && s.sortOn, on && sort.desc && s.sortDesc]} />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody ref={body}>
              {rows.map(({ it, st }, i) => {
                const repo = it.repository ?? '';
                const group = grouped && (i === 0 || rows[i - 1].it.repository !== it.repository);
                const inRepo = group ? rows.filter((r) => r.it.repository === it.repository) : [];
                const on = it.id === selectedId;
                return (
                  <Fragment key={it.id}>
                    {group && (
                      <tr>
                        <th scope="rowgroup" colSpan={span} {...stylex.props(s.grp)}>
                          <div {...stylex.props(s.grpIn)}>
                            <Icon name="k-Repository" xstyle={s.kindIcon} />
                            <span {...stylex.props(x.mono)}>{repo || 'No Repository'}</span>
                            <span {...stylex.props(x.n)}>
                              {inRepo.filter((r) => r.st.word === 'Ready').length} ready · {inRepo.length} total
                            </span>
                          </div>
                        </th>
                      </tr>
                    )}
                    <tr data-id={it.id} tabIndex={it.id === tabRow ? 0 : -1} aria-selected={on} onClick={() => onSelect?.(it, true)} {...stylex.props(s.row, on && s.rowOn)}>
                      <td {...stylex.props(s.td)}>
                        <span {...stylex.props(s.kind)}>
                          <Icon name={kindIcon(it.kind)} size={15} xstyle={s.kindIcon} />
                          <span {...stylex.props(x.truncate, s.phoneHide)}>{it.kind}</span>
                        </span>
                      </td>
                      <td {...stylex.props(s.td)}>
                        <div data-testid="item-title" {...stylex.props(s.t1)}>
                          {it.title}
                        </div>
                        <div {...stylex.props(s.t2)}>
                          <span {...stylex.props(x.mono)} title={it.id}>
                            {shortId(it.id)}
                          </span>
                          {repo && ` · ${repo}`}
                        </div>
                      </td>
                      <td {...stylex.props(s.td)}>
                        <StatusMark tone={st.tone} word={st.word} wordStyle={s.phoneHide} />
                      </td>
                      <td {...stylex.props(s.td, s.hideSm)}>
                        <Pri p={it.priority} />
                      </td>
                      <td {...stylex.props(s.td, s.r, s.numCell, it.blockedBy > 0 ? s.bad : s.zero)}>{it.blockedBy}</td>
                      <td {...stylex.props(s.td, s.r, s.numCell, s.hideSm, it.unblocks > 0 ? s.good : s.zero)}>{it.unblocks}</td>
                      <td {...stylex.props(s.td, s.hideMd)}>
                        <Who name={it.assignee} />
                      </td>
                      <td {...stylex.props(s.td, s.r, s.age, s.hideMd)}>{ageDays(it.createdAt, now)}</td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {frontier && (
        <Hints
          items={[
            [['↑', '↓'], 'move'],
            [['Enter'], 'open packet'],
            [['G'], 'grab next ready'],
            [['/'], 'search'],
            [['Esc'], 'close'],
          ]}
        />
      )}
    </>
  );
}
