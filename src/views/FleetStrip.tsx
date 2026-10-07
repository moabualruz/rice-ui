import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { t } from '../tokens/tokens.stylex';
import { bp } from '../ui/media.stylex';
import type { FleetHealth, Item, RunnerInfo } from '../lib/api';
import { ago, statusOf } from '../lib/status';
import { runnerStatusOf } from '../lib/runnerStatus';
import { Gauge, LEVEL_TONE, LEVEL_WORD, Meter, level } from '../ui/charts';
import { Icon } from '../ui/Icon';
import { IconButton, Status, x } from '../ui/kit';
import { useTimeLabelClock } from './useMetricFreshnessClock';

// The bottom fleet strip (DESIGN.md section 1, docs/design/requirements.md): a paged viewport of at most
// two cards, one per contributing machine plus the runner-queues and pipelines cards, advancing two at
// a time and wrapping, filterable by contribution kind and health. Each card draws the design's marks:
// a machine its CPU gauge and memory and disk meters, the queues card a bar per runner, the pipelines
// card the pass rate. Where the API has no number yet, the card says so and links the fix.
type Machine = FleetHealth['machines'] extends (infer M)[] | null | undefined ? M : never;
export type FleetCard =
  | { type: 'machine'; id: string; label: string; capabilities: string[]; healthy: boolean; m: Machine }
  | { type: 'queues'; id: 'runner-queues'; runners: { r: Item; info?: RunnerInfo; queued: number }[] }
  | { type: 'pipelines'; id: 'pipelines'; p: FleetHealth['pipelines'] };

// fleetToCards maps the fleet rollup onto strip cards: machines first, then the queues and pipelines.
export function fleetToCards(f: FleetHealth): FleetCard[] {
  const machines = f.machines ?? [];
  return [
    ...machines.map((m): FleetCard => ({ type: 'machine', id: m.machine.id, label: m.machine.title, capabilities: m.capabilities ?? [], healthy: m.healthy, m })),
    { type: 'queues', id: 'runner-queues', runners: machines.flatMap((m) => (m.runners ?? []).map((r) => ({ r, info: m.runnerState?.[r.id], queued: m.queued?.[r.id] ?? 0 }))) },
    { type: 'pipelines', id: 'pipelines', p: f.pipelines },
  ];
}

// PAGE_SIZE is fixed by the requirement: at most 2 cards visible, advancing 2 at a time.
const PAGE_SIZE = 2;

const s = stylex.create({
  strip: {
    display: 'grid',
    gridTemplateColumns: { default: 'auto minmax(0, 1fr) minmax(0, 1fr)', [bp.small]: 'minmax(0, 1fr)' },
    gap: '1px',
    backgroundColor: t.border,
  },
  controls: {
    display: 'flex',
    flexDirection: { default: 'column', [bp.small]: 'row' },
    flexWrap: 'wrap',
    alignItems: { default: 'stretch', [bp.small]: 'center' },
    gap: t.sp3,
    backgroundColor: t.surface,
    paddingBlock: t.sp4,
    paddingInline: t.sp4,
    fontSize: t.fs1,
    color: t.fg3,
    minWidth: 0,
  },
  pager: { display: 'flex', alignItems: 'center', gap: t.sp1, justifyContent: 'space-between' },
  prev: { transform: 'rotate(180deg)' },
  pos: { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: t.fg2 },
  filter: { height: '28px', fontSize: t.fs1, maxWidth: '150px' },
  links: { display: 'flex', flexWrap: 'wrap', gap: t.sp3 },
  link: { color: t.accentText, textDecoration: { default: 'none', ':hover': 'underline' } },
  card: { backgroundColor: t.surface, paddingBlock: t.sp5, paddingInline: t.sp6, minWidth: 0 },
  fh: { display: 'flex', alignItems: 'center', gap: t.sp4, marginBottom: t.sp4, minWidth: 0 },
  fhIcon: { color: t.fg3 },
  b: { fontWeight: t.fwAnnounce, whiteSpace: 'nowrap' },
  muted: { color: t.fg3, fontSize: t.fs1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 },
  st: { marginInlineStart: 'auto', flexShrink: 0 },
  gaugeRow: { display: 'flex', alignItems: 'center', gap: t.sp5 },
  cpu: { display: 'grid', justifyItems: 'center', gap: t.sp1 },
  metricName: { display: 'grid', gap: t.sp1 },
  meters: {
    display: 'grid',
    gridTemplateColumns: 'auto 1fr auto',
    rowGap: t.sp2,
    columnGap: t.sp4,
    alignItems: 'center',
    fontSize: t.fs1,
    color: t.fg2,
    minWidth: 0,
    flexGrow: 1,
  },
  mv: { color: t.fg, fontWeight: t.fwEmph, textAlign: 'end', fontVariantNumeric: 'tabular-nums' },
  age: { color: t.fg3, fontSize: t.fs1, whiteSpace: 'nowrap' },
  ageStale: { color: t.danger, fontSize: t.fs1, fontWeight: t.fwEmph, whiteSpace: 'nowrap' },
  qd: { display: 'grid', gridTemplateColumns: 'minmax(64px, auto) 1fr 28px', rowGap: t.sp3, columnGap: t.sp4, alignItems: 'center', fontSize: t.fs1, color: t.fg2 },
  qn: { fontSize: t.fs2, color: t.fg, textAlign: 'end', fontWeight: t.fwAnnounce, fontVariantNumeric: 'tabular-nums' },
  pstat: { display: 'flex', alignItems: 'flex-end', gap: t.sp5, marginBottom: t.sp4 },
  big: { fontSize: '22px', lineHeight: 1, fontWeight: t.fwAnnounce, fontVariantNumeric: 'tabular-nums' },
  counts: { display: 'flex', gap: t.sp6, fontSize: t.fs1, color: t.fg2 },
  foot: { fontSize: t.fs1, color: t.fg3, marginTop: t.sp3, marginBottom: 0 },
  msg: { backgroundColor: t.surface, paddingBlock: t.sp5, paddingInline: t.sp6, color: t.fg2, fontSize: t.fs1, gridColumn: '1 / -1' },
  bad: { color: t.danger },
  // A meter track with nothing reported: the empty bar the design draws.
  empty: { display: 'block', height: '6px', borderRadius: t.rPill, backgroundColor: t.surfaceSunk, boxShadow: `inset 0 0 0 1px ${t.border}`, minWidth: '40px' },
});

const pct = (v: number | undefined) => (v === undefined ? undefined : Math.round(v * 100));
const METRIC_STALE_AFTER = 2 * 60 * 1000;

function MetricAge({ label, value, observedAt, now }: { label: string; value: number | undefined; observedAt?: string; now: number }) {
  if (value === undefined) return null;
  const sampleMs = observedAt ? Date.parse(observedAt) : NaN;
  if (!Number.isFinite(sampleMs)) return <span {...stylex.props(s.age)} title={`${label} sample time unavailable`}>time unknown</span>;
  const stale = now - sampleMs > METRIC_STALE_AFTER;
  return (
    <time
      dateTime={new Date(sampleMs).toISOString()}
      title={`${label} sample observed at ${new Date(sampleMs).toISOString()}`}
      {...stylex.props(stale ? s.ageStale : s.age)}
    >
      {stale ? 'Stale · ' : ''}{ago(observedAt, now)}
    </time>
  );
}

function MachineCard({ c, now }: { c: Extract<FleetCard, { type: 'machine' }>; now: number }) {
  const h = c.m.health ?? {};
  const [cpu, mem, disk] = [pct(h.cpu), pct(h.mem), pct(h.disk ?? h.io)];
  const diskKey = h.disk !== undefined ? 'disk' : 'io';
  const known = [cpu, mem, disk].filter((v): v is number => v !== undefined);
  const lv = level(Math.max(0, ...known));
  const runners = c.m.runners ?? [];
  return (
    <section {...stylex.props(s.card)} aria-label={`Machine ${c.label}`}>
      <div {...stylex.props(s.fh)}>
        <Icon name="k-Machine" size={15} xstyle={s.fhIcon} />
        <b {...stylex.props(x.mono, s.b)}>{c.label}</b>
        <span {...stylex.props(s.muted)}>{c.capabilities.join(', ') || 'observe only'}</span>
        <span {...stylex.props(s.st)}>
          {!c.healthy ? <Status tone="blocked" word={statusOf(c.m.machine).word} /> : known.length ? <Status tone={LEVEL_TONE[lv]} word={LEVEL_WORD[lv]} /> : <Status tone="ready" word="Up" />}
        </span>
      </div>
      {/* The design's shape either way: a metric the backend does not report reads as a dash. */}
      <div {...stylex.props(s.gaugeRow)}>
        <div {...stylex.props(s.cpu)}>
          <Gauge value={cpu ?? null} label="CPU" size={72} />
          <MetricAge label="CPU" value={cpu} observedAt={c.m.healthObservedAt?.cpu} now={now} />
        </div>
        <div {...stylex.props(s.meters)}>
          {(
            [
              ['Mem', mem, 'mem'],
              [h.disk !== undefined ? 'Disk' : 'IO', disk, diskKey],
            ] as const
          ).map(([l, v, keyName]) => (
            <span key={l} style={{ display: 'contents' }}>
              <span {...stylex.props(s.metricName)}>
                {l}
                <MetricAge label={l} value={v} observedAt={c.m.healthObservedAt?.[keyName]} now={now} />
              </span>
              {v === undefined ? <span {...stylex.props(s.empty)} role="img" aria-label={`${c.label} ${l} not reported`} /> : <Meter value={v} label={`${c.label} ${l} ${v} percent, ${LEVEL_WORD[level(v)]}`} />}
              <b {...stylex.props(s.mv)}>{v === undefined ? '-' : `${v}%`}</b>
            </span>
          ))}
          {/* Its runners and their queues: the runner-queues card, per machine. */}
          {runners.slice(0, 3).map((r) => (
            <span key={r.id} style={{ display: 'contents' }}>
              <span {...stylex.props(x.mono, x.truncate, r.status === 'offline' && s.bad)} title={`${r.title}: ${runnerStatusOf(r, c.m.runnerState?.[r.id]).word}`}>
                {r.title.replace(`${c.label}/`, '')}
              </span>
              <Meter value={((c.m.queued?.[r.id] ?? 0) / 4) * 100} label={`${r.title} ${c.m.queued?.[r.id] ?? 0} jobs queued`} flat />
              <b {...stylex.props(s.mv)}>{c.m.queued?.[r.id] ?? 0}</b>
            </span>
          ))}
        </div>
      </div>
      <p {...stylex.props(s.foot)}>
        {runners.filter((r) => runnerStatusOf(r, c.m.runnerState?.[r.id]).online).length} of {runners.length} runners online{runners.length > 3 ? `, ${runners.length - 3} more in Runners` : ''}.
        {!known.length && (
          <>
            {' '}
            No CPU, memory or disk yet: <a href="#/config" {...stylex.props(s.link)}>configure metrics</a>.
          </>
        )}
      </p>
    </section>
  );
}

function QueuesCard({ c }: { c: Extract<FleetCard, { type: 'queues' }> }) {
  const online = c.runners.filter(({ r, info }) => runnerStatusOf(r, info).online);
  const unreported = c.runners.filter(({ r, info }) => runnerStatusOf(r, info).unreported);
  const offline = c.runners.filter(({ r }) => r.status === 'offline');
  const max = Math.max(4, ...c.runners.map((q) => q.queued));
  return (
    <section {...stylex.props(s.card)} aria-label="Runner queues">
      <div {...stylex.props(s.fh)}>
        <Icon name="k-Runner" size={15} xstyle={s.fhIcon} />
        <b {...stylex.props(s.b)}>Runner queues</b>
        <span {...stylex.props(s.muted)}>
          {online.length} of {c.runners.length} online
        </span>
      </div>
      {c.runners.length === 0 ? (
        <p {...stylex.props(s.foot)}>No runners reported. Enroll a machine with the fleet agent to see its queues.</p>
      ) : (
        <div {...stylex.props(s.qd)}>
          {c.runners.slice(0, 5).map(({ r, queued }) => (
            <span key={r.id} style={{ display: 'contents' }}>
              <span {...stylex.props(x.mono, x.truncate, r.status === 'offline' && s.bad)} title={r.id}>
                {r.title}
              </span>
              <Meter value={(queued / max) * 100} label={`${r.title} ${queued} jobs queued`} flat />
              <b {...stylex.props(s.qn)}>{queued}</b>
            </span>
          ))}
        </div>
      )}
      {offline.length > 0 && (
        <p {...stylex.props(s.foot)}>
          {offline.map(({ r }) => r.title).join(', ')} offline{c.runners.length > 5 ? `; ${c.runners.length - 5} more in Runners` : ''}.
        </p>
      )}
      {unreported.length > 0 && <p {...stylex.props(s.foot)}>{unreported.length} unreported.</p>}
    </section>
  );
}

function PipelinesCard({ c }: { c: Extract<FleetCard, { type: 'pipelines' }> }) {
  const finished = c.p.passed + c.p.failed;
  const rate = finished ? Math.round((c.p.passed / finished) * 100) : null;
  return (
    <section {...stylex.props(s.card)} aria-label="Pipelines">
      <div {...stylex.props(s.fh)}>
        <Icon name="k-Pipeline" size={15} xstyle={s.fhIcon} />
        <b {...stylex.props(s.b)}>Pipelines</b>
        <span {...stylex.props(s.muted)}>latest run of each workflow</span>
      </div>
      <div {...stylex.props(s.pstat)}>
        <b {...stylex.props(s.big)}>{rate === null ? '-' : `${rate}%`}</b>
        {rate === null ? <Status tone="done" word="no finished runs" /> : <Status tone={rate >= 90 ? 'ready' : 'review'} word="pass rate" />}
      </div>
      <div {...stylex.props(s.counts)}>
        <span>
          <b {...stylex.props(s.mv)}>{c.p.running}</b> running
        </span>
        <span>
          <b {...stylex.props(s.mv)}>{c.p.passed}</b> passed
        </span>
        <span>
          <b {...stylex.props(s.mv)}>{c.p.failed}</b> failed
        </span>
      </div>
      <p {...stylex.props(s.foot)}>Per-run history (the last 12 runs) is not served by the API yet.</p>
    </section>
  );
}

// FleetStrip pages the cards. cards is null while the first fleet request is in flight; error reports a
// failed request so an outage never reads as an empty fleet. links are the configured fleet.links (name
// to URL, e.g. a Gatus status page and Grafana dashboards), listed under the pager.
export function FleetStrip({ cards, error, links }: { cards: FleetCard[] | null; error?: string | null; links?: FleetHealth['links'] }) {
  const [page, setPage] = useState(0);
  const [kind, setKind] = useState('all');
  const [health, setHealth] = useState('all');
  const samples = cards?.flatMap((card) => card.type === 'machine' ? Object.values(card.m.healthObservedAt ?? {}) : []) ?? [];
  const now = useTimeLabelClock(samples, undefined, [], samples);
  if (error)
    return (
      <div {...stylex.props(s.strip)}>
        <p role="alert" {...stylex.props(s.msg, s.bad)}>
          Fleet unavailable: {error.replace(/^Error: /, '')}
        </p>
      </div>
    );
  if (cards === null)
    return (
      <div {...stylex.props(s.strip)}>
        <p role="status" {...stylex.props(s.msg)}>
          Loading fleet...
        </p>
      </div>
    );

  // Machines are filtered by contribution kind and health and grouped by their primary contribution
  // kind; the runner-queues and pipelines summaries always follow.
  const machines = cards.filter((c): c is Extract<FleetCard, { type: 'machine' }> => c.type === 'machine');
  const kinds = [...new Set(machines.flatMap((c) => c.capabilities))].sort();
  const shown = [
    ...machines
      .filter((c) => (kind === 'all' || c.capabilities.includes(kind)) && (health === 'all' || c.healthy === (health === 'up')))
      .sort((a, b) => (a.capabilities[0] ?? '').localeCompare(b.capabilities[0] ?? '')),
    ...cards.filter((c) => c.type !== 'machine'),
  ];
  const refilter = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => {
    set(e.target.value);
    setPage(0);
  };
  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  // A live refresh can shrink the fleet under the current page: clamp to the last page that exists.
  const current = Math.min(page, pageCount - 1);
  const visible = shown.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);
  // Advance by whole pages, wrapping past either end (requirement: wraps cleanly).
  const step = (dir: 1 | -1) => setPage((current + dir + pageCount) % pageCount);

  return (
    <div {...stylex.props(s.strip)}>
      <div {...stylex.props(s.controls)}>
        <div {...stylex.props(s.pager)}>
          <IconButton icon="i-chev" label="Previous fleet cards" onClick={() => step(-1)} xstyle={s.prev} />
          <span {...stylex.props(s.pos)} aria-label="Fleet page position">
            {current + 1} of {pageCount}
          </span>
          <IconButton icon="i-chev" label="Next fleet cards" onClick={() => step(1)} />
        </div>
        <select aria-label="Contribution" {...stylex.props(x.select, s.filter)} value={kind} onChange={refilter(setKind)}>
          <option value="all">All contributions</option>
          {kinds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <select aria-label="Health" {...stylex.props(x.select, s.filter)} value={health} onChange={refilter(setHealth)}>
          <option value="all">Any health</option>
          <option value="up">Up</option>
          <option value="down">Down</option>
        </select>
        {links && Object.keys(links).length > 0 && (
          <span {...stylex.props(s.links)}>
            {Object.entries(links)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([name, url]) => (
                <a key={name} {...stylex.props(s.link)} href={url} target="_blank" rel="noreferrer">
                  {name}
                </a>
              ))}
          </span>
        )}
      </div>
      {visible.map((c) =>
        c.type === 'machine' ? <MachineCard key={c.id} c={c} now={now} /> : c.type === 'queues' ? <QueuesCard key={c.id} c={c} /> : <PipelinesCard key={c.id} c={c} />,
      )}
      {visible.length < PAGE_SIZE && <div {...stylex.props(s.card)} />}
    </div>
  );
}
