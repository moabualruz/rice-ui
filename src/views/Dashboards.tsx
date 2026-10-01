import * as stylex from '@stylexjs/stylex';
import { useEffect, useRef, useState } from 'react';

import { t } from '../tokens/tokens.stylex';
import { bp } from '../ui/media.stylex';
import { countOf, getScopeGraph, getSeries, type FleetHealth, type Graph, type Item, type Series, type Stats, type WatchMessage } from '../lib/api';
import { subscribeLiveMessages } from '../lib/live';
import { ago } from '../lib/status';
import { useLoad } from '../lib/useLoad';
import { useTimeLabelClock } from './useMetricFreshnessClock';
import { BarChart, Gauge, LEVEL_TONE, LEVEL_WORD, LineChart, Meter, Spark, level } from '../ui/charts';
import { Icon } from '../ui/Icon';
import { Failed, Hints, Legend, LegendItem, Seg, Skeleton, Status, ViewHead, x } from '../ui/kit';

// Dashboards (docs/design/od/unified/DESIGN.md section 6, dashboards.html): the hairline stat strip
// (Ready, Blocked, Runners online, Pipeline pass, Open PullRequests), each with its delta and sparkline
// where history exists; the 4w/12w/26w range; the eight charts; then the incident and SLO numbers.
// Graph counts and the fleet come from /api/stats and /api/fleet; the weekly history (tile deltas and
// sparklines, throughput, opened vs blocked, frontier size, pipeline runs) from /api/stats/series,
// scoped (no metrics backend needed). A chart whose data the API does
// not serve says so, names what is missing, and links the fix, instead of drawing nothing. Tiles and
// machine marks drill into the matching list or packet.
const s = stylex.create({
  stats: {
    display: 'grid',
    gridTemplateColumns: { default: 'repeat(5, minmax(0, 1fr))', [bp.mid]: 'repeat(3, minmax(0, 1fr))', [bp.narrow]: 'repeat(2, minmax(0, 1fr))' },
    gap: '1px',
    backgroundColor: t.border,
    marginInline: { default: `calc(${t.sp9} * -1)`, [bp.narrow]: `calc(${t.sp5} * -1)` },
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: t.border,
  },
  tile: {
    backgroundColor: { default: t.bg, [bp.hover]: { default: t.bg, ':hover': t.surface } },
    paddingBlock: t.sp5,
    paddingInline: t.sp6,
    minWidth: 0,
    borderWidth: 0,
    textAlign: 'start',
    color: t.fg,
    fontFamily: 'inherit',
    fontSize: 'inherit',
    cursor: 'pointer',
  },
  inset: { marginInline: 0, borderTopWidth: '1px', borderTopStyle: 'solid', borderTopColor: t.border },
  capsBlock: { display: 'block' },
  v: { display: 'flex', alignItems: 'baseline', gap: t.sp4, marginTop: t.sp2 },
  vb: { minWidth: 0, overflowWrap: 'anywhere', fontSize: t.fs5, lineHeight: 1, fontWeight: t.fwAnnounce, letterSpacing: t.trackDisplay, fontVariantNumeric: 'tabular-nums' },
  row2: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: t.sp4, marginTop: t.sp3, minHeight: '24px' },
  delta: { fontSize: t.fs1, fontWeight: t.fwEmph, whiteSpace: 'nowrap' },
  good: { color: t.success },
  bad: { color: t.danger },
  flat: { color: t.fg3 },
  sample: { display: 'block', marginTop: t.sp1, color: t.fg3, fontSize: t.fs1 },
  sampleStale: { display: 'block', marginTop: t.sp1, color: t.danger, fontSize: t.fs1, fontWeight: t.fwEmph },
  charts: { display: 'grid', gridTemplateColumns: { default: 'repeat(2, minmax(0, 1fr))', [bp.mid]: 'minmax(0, 1fr)' }, gap: t.sp8, marginTop: t.sp8 },
  chart: { margin: 0, minWidth: 0 },
  wide: { gridColumn: '1 / -1' },
  panelH: { display: 'flex', alignItems: 'baseline', gap: t.sp5, flexWrap: 'wrap', marginBottom: t.sp3 },
  h2: { margin: 0, fontFamily: t.fontDisplay, fontSize: t.fs3, lineHeight: t.lhSnug, fontWeight: t.fwAnnounce, letterSpacing: t.trackDisplay },
  q: { margin: 0, color: t.fg3, fontSize: t.fs1 },
  na: { display: 'grid', gap: t.sp3, justifyItems: 'start', paddingBlock: t.sp8, paddingInline: t.sp6, color: t.fg2, fontSize: t.fs1, minHeight: '180px', alignContent: 'center' },
  naT: { color: t.fg, fontWeight: t.fwAnnounce, fontSize: t.fs2, display: 'flex', alignItems: 'center', gap: t.sp3 },
  naIcon: { color: t.warn },
  a: { color: t.accentText, textDecoration: { default: 'none', ':hover': 'underline' } },
  swatch: { width: '24px', height: '12px', overflow: 'visible', flexShrink: 0 },
  mrow: {
    display: 'grid',
    gridTemplateColumns: { default: '88px repeat(3, minmax(0, 1fr))', [bp.small]: 'minmax(0, 1fr)' },
    rowGap: t.sp4,
    columnGap: t.sp6,
    alignItems: 'center',
    fontSize: t.fs1,
    width: '100%',
    paddingBlock: t.sp4,
    paddingInline: 0,
    borderWidth: 0,
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: { default: t.border, ':first-child': 'transparent' },
    backgroundColor: 'transparent',
    color: t.fg,
    textAlign: 'start',
    fontFamily: 'inherit',
    cursor: 'pointer',
  },
  meters: { display: 'grid', gridTemplateColumns: '34px 1fr 38px', gap: t.sp4, alignItems: 'center', color: t.fg2 },
  mv: { color: t.fg, fontWeight: t.fwEmph, textAlign: 'end', fontVariantNumeric: 'tabular-nums' },
  gauges: { display: 'grid', gridTemplateColumns: { default: 'repeat(2, minmax(0, 1fr))', [bp.narrow]: 'minmax(0, 1fr)' }, gap: t.sp8 },
  gauge: {
    display: 'flex',
    alignItems: 'center',
    gap: t.sp6,
    minWidth: 0,
    paddingBlock: t.sp2,
    borderWidth: 0,
    backgroundColor: 'transparent',
    color: t.fg,
    textAlign: 'start',
    fontFamily: 'inherit',
    fontSize: 'inherit',
    cursor: 'pointer',
  },
  gaugeList: { listStyle: 'none', margin: 0, marginTop: t.sp3, padding: 0, fontSize: t.fs1, color: t.fg2, display: 'grid', gap: t.sp2 },
  panel: { marginTop: t.sp10 },
  slo: { display: 'grid', gridTemplateColumns: '1fr 2fr auto', gap: t.sp5, alignItems: 'center', fontSize: t.fs1, color: t.fg2, marginTop: t.sp4 },
});

const RANGES = [
  { value: '4', label: '4w' },
  { value: '12', label: '12w' },
  { value: '26', label: '26w' },
] as const;
type Weeks = (typeof RANGES)[number]['value'];
type Bucket = NonNullable<Series['buckets']>[number];
type Machine = FleetHealth['machines'] extends (infer M)[] | null | undefined ? M : never;
// Two rollup periods tolerate one missed 1m collection; vmagent scrapes every 30s.
const METRIC_STALE_AFTER = 2 * 60 * 1000;
const SNAPSHOT_STALE_AFTER = 2 * 60 * 60 * 1000;

type SnapshotSample = NonNullable<WatchMessage['statsSnapshot']>;

function isStatsSnapshotSample(value: unknown): value is SnapshotSample {
  if (!value || typeof value !== 'object') return false;
  const sample = value as Record<string, unknown>;
  return typeof sample.at === 'string' && Number.isFinite(Date.parse(sample.at)) &&
    ['frontierSize', 'blocked', 'openPullRequests', 'runnersOnline'].every((key) => typeof sample[key] === 'number' && Number.isFinite(sample[key])) &&
    (sample.fleetUtilisation === null || typeof sample.fleetUtilisation === 'number' && Number.isFinite(sample.fleetUtilisation));
}

function applySnapshotSample(buckets: Bucket[], sample: SnapshotSample): Bucket[] {
  const at = Date.parse(sample.at);
  const index = buckets.findIndex((bucket, i) => {
    const start = Date.parse(bucket.start);
    const nextStart = buckets[i + 1] ? Date.parse(buckets[i + 1].start) : Number.POSITIVE_INFINITY;
    return Number.isFinite(start) && start <= at && at < nextStart;
  });
  if (index < 0) return buckets;
  return buckets.map((bucket, i) => i === index ? {
    ...bucket,
    frontierSize: sample.frontierSize,
    blocked: sample.blocked,
    openPullRequests: sample.openPullRequests,
    runnersOnline: sample.runnersOnline,
    fleetUtilisation: sample.fleetUtilisation ?? undefined,
  } : bucket);
}

function metricFreshness(m: Machine, now: number) {
  const metrics = [
    ['CPU', 'cpu', m.health?.cpu],
    ['Mem', 'mem', m.health?.mem],
    [m.health?.disk !== undefined ? 'Disk' : 'IO', m.health?.disk !== undefined ? 'disk' : 'io', m.health?.disk ?? m.health?.io],
  ] as const;
  const samples = metrics.filter(([, , value]) => value !== undefined).map(([name, key]) => {
    const at = m.healthObservedAt?.[key];
    return { name, at, ms: at ? Date.parse(at) : NaN };
  });
  const stale = samples.filter((sample) => Number.isFinite(sample.ms) && now - sample.ms > METRIC_STALE_AFTER).sort((a, b) => a.ms - b.ms)[0];
  if (stale?.at && Number.isFinite(stale.ms)) {
    return { label: `Metrics stale · ${stale.name} ${ago(stale.at, now)}`, title: `Oldest metric sample: ${stale.name} at ${new Date(stale.ms).toISOString()}`, stale: true };
  }
  const missing = samples.filter((sample) => !sample.at || !Number.isFinite(sample.ms));
  if (missing.length) {
    return { label: 'Metric sample time unknown', title: `No valid sample time for ${missing.map((sample) => sample.name).join(', ')}`, stale: false };
  }
  const oldest = samples.sort((a, b) => a.ms - b.ms)[0];
  if (!oldest?.at) return { label: 'Metric sample time unknown', title: 'No metric sample time available', stale: false };
  return { label: `Metrics current · ${oldest.name} ${ago(oldest.at, now)}`, title: `Oldest metric sample: ${oldest.name} at ${new Date(oldest.ms).toISOString()}`, stale: false };
}

// weekOf labels a bucket by its week's start ("7 Sep").
export const weekOf = (b: Bucket) => new Date(b.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

// column reads one field across the buckets; a field a bucket lacks (the snapshot fields before the
// hourly snapshots began, or on a scoped view) leaves the column empty rather than zero.
export function column(bs: Bucket[], f: (b: Bucket) => number | undefined): number[] {
  const vs = bs.map(f);
  return vs.every((v) => v !== undefined) ? (vs as number[]).map((v) => Math.round(v)) : [];
}

function Chart({ id, title, question, wide, children, legend }: { id: string; title: string; question: string; wide?: boolean; children: React.ReactNode; legend?: React.ReactNode }) {
  return (
    <figure {...stylex.props(s.chart, wide && s.wide)} aria-labelledby={`h-${id}`}>
      <div {...stylex.props(s.panelH)}>
        <h2 id={`h-${id}`} {...stylex.props(s.h2)}>
          {title}
        </h2>
        <p {...stylex.props(s.q)}>{question}</p>
      </div>
      <div {...stylex.props(x.frame)}>
        {children}
        {legend}
      </div>
    </figure>
  );
}

// NotAvailable is a chart's designed missing-data state: what is missing, why, and the fix.
function NotAvailable({ why, fix, href }: { why: string; fix?: string; href?: string }) {
  return (
    <div {...stylex.props(s.na)}>
      <span {...stylex.props(s.naT)}>
        <Icon name="i-alert" xstyle={s.naIcon} />
        Not available yet
      </span>
      <span>{why}</span>
      {fix && (href ? <a href={href} {...stylex.props(s.a)}>{fix}</a> : <span>{fix}</span>)}
    </div>
  );
}

const swatch = (color: string, kind: 'line' | 'dash' | 'bar' = 'bar') => (
  <svg {...stylex.props(s.swatch)} aria-hidden="true">
    {kind === 'bar' ? <rect x="4" y="1" width="16" height="10" rx="2" style={{ fill: color }} /> : <line x1="0" x2="24" y1="6" y2="6" style={{ stroke: color, strokeWidth: 2, strokeDasharray: kind === 'dash' ? '5 4' : undefined }} />}
  </svg>
);

const minutes = (sec: number) => (sec > 0 ? (sec < 3600 ? `${Math.round(sec / 60)}m` : `${(sec / 3600).toFixed(1)}h`) : '-');

// REL are the dependency relations the edges chart stacks, bottom first (the mock's order).
export const REL = ['blocks', 'depends-on', 'implements', 'decides', 'documents'] as const;
const scopeEdges = (scope: string) => getScopeGraph(scope, [...REL]);
// edgesByRepo counts each relation's edges per Repository, attributing an edge to its source's
// Repository (a Repository node is its own); edges from outside any Repository are left out. Busiest
// Repository first.
export function edgesByRepo(g: Graph): { repos: string[]; counts: number[][] } {
  const repoOf = new Map(g.nodes.map((n) => [n.id, n.kind === 'Repository' ? n.title : n.repository]));
  const by = new Map<string, number[]>();
  for (const e of g.edges) {
    const repo = repoOf.get(e.src);
    const j = REL.indexOf(e.rel as (typeof REL)[number]);
    if (!repo || j < 0) continue;
    if (!by.has(repo)) by.set(repo, REL.map(() => 0));
    by.get(repo)![j]++;
  }
  const repos = [...by.keys()].sort((a, b) => by.get(b)!.reduce((x, y) => x + y) - by.get(a)!.reduce((x, y) => x + y) || a.localeCompare(b));
  return { repos, counts: REL.map((_, j) => repos.map((r) => by.get(r)![j])) };
}

export function Dashboards({
  stats: st,
  error,
  fleet,
  scopeTitle = 'All workspaces',
  scope = '',
  reload = 0,
  now: nowOverride,
  onDrill,
  onOpen,
  load = getSeries,
  loadEdges = scopeEdges,
}: {
  stats: Stats | null;
  error?: string | null;
  fleet?: FleetHealth | null;
  scopeTitle?: string;
  scope?: string;
  reload?: number;
  now?: number;
  onDrill?: (view: string, filter?: string) => void;
  onOpen?: (it: Item) => void;
  load?: (scope: string, weeks: 4 | 12 | 26) => Promise<Series>;
  loadEdges?: (scope: string) => Promise<Graph>;
}) {
  const [weeks, setWeeksState] = useState<Weeks>(() => (localStorage.getItem('rice.weeks') as Weeks) || '12');
  const setWeeks = (w: Weeks) => {
    localStorage.setItem('rice.weeks', w);
    setWeeksState(w);
  };
  const [rev, setRev] = useState(0);
  const [snapshotRev, setSnapshotRev] = useState(0);
  const [pushedSnapshot, setPushedSnapshot] = useState<{ scope: string; weeks: Weeks; cursor: number; sample: SnapshotSample } | null>(null);
  const hist = useLoad(() => load(scope, Number(weeks) as 4 | 12 | 26), [scope, weeks, load, rev, reload, snapshotRev], true, [scope, weeks, load]);
  const hasCurrentHistory = hist.data?.scope === scope && hist.data.weeks === Number(weeks);
  const lastSnapshotCursor = useRef(0);
  const pendingSnapshotReconcile = useRef<{ scope: string; weeks: Weeks; at: string } | null>(null);
  useEffect(() => {
    const pending = pendingSnapshotReconcile.current;
    if (hasCurrentHistory && hist.data && pending !== null) {
      pendingSnapshotReconcile.current = null;
      if (scope === '' && pending.scope === scope && pending.weeks === weeks && pending.at === hist.data.latestSnapshotAt) {
        setSnapshotRev((current) => current + 1);
      }
    }
    return subscribeLiveMessages((event) => {
      if (event.kind === 'reset' || event.kind === 'bootstrap') {
        lastSnapshotCursor.current = event.cursor;
        pendingSnapshotReconcile.current = null;
        setPushedSnapshot(null);
        return;
      }
      if (scope !== '' || event.kind !== 'stats_snapshot') return;
      if (event.cursor <= lastSnapshotCursor.current) return;
      lastSnapshotCursor.current = event.cursor;
      const sample = event.statsSnapshot;
      if (!isStatsSnapshotSample(sample)) {
        setSnapshotRev((current) => current + 1);
        return;
      }
      setPushedSnapshot((current) => {
        if (current?.scope === scope && current.weeks === weeks && current.cursor >= event.cursor) return current;
        return { scope, weeks, cursor: event.cursor, sample };
      });
      if (hasCurrentHistory && hist.data?.latestSnapshotAt === sample.at) setSnapshotRev((current) => current + 1);
      else if (!hasCurrentHistory) {
        const pending = pendingSnapshotReconcile.current;
        if (pending === null || pending.scope !== scope || pending.weeks !== weeks || Date.parse(sample.at) >= Date.parse(pending.at)) {
          pendingSnapshotReconcile.current = { scope, weeks, at: sample.at };
        }
      }
    });
  }, [scope, weeks, hist.data, hasCurrentHistory]);
  // The weekly history for the scope (GET /api/stats/series): throughput, pipelines and incidents per
  // week everywhere; frontier size and blocked from the hourly snapshots, unscoped only.
  const baseBuckets = hist.data?.buckets ?? [];
  const currentPushedSnapshot = scope === '' && pushedSnapshot?.scope === scope && pushedSnapshot.weeks === weeks ? pushedSnapshot : null;
  const pushedAtMs = currentPushedSnapshot ? Date.parse(currentPushedSnapshot.sample.at) : NaN;
  const baseSnapshotMs = hist.data?.latestSnapshotAt ? Date.parse(hist.data.latestSnapshotAt) : NaN;
  const pushedIsNewer = hist.data?.weeks === Number(weeks) && Number.isFinite(pushedAtMs) && (!Number.isFinite(baseSnapshotMs) || pushedAtMs > baseSnapshotMs);
  const bs = pushedIsNewer ? applySnapshotSample(baseBuckets, currentPushedSnapshot!.sample) : baseBuckets;
  const latestSnapshotAt = pushedIsNewer ? currentPushedSnapshot!.sample.at : hist.data?.latestSnapshotAt ?? null;
  const metricSamples = fleet?.machines?.flatMap((machine) => Object.values(machine.healthObservedAt ?? {})) ?? [];
  const sloSamples = st?.errorBudgets.map((budget) => budget.observedAt).filter((sample): sample is string => Boolean(sample)) ?? [];
  const metricAndSloSamples = [...metricSamples, ...sloSamples];
  const now = useTimeLabelClock([...metricAndSloSamples, latestSnapshotAt ?? undefined], nowOverride, [], metricSamples);
  const latestSnapshotMs = latestSnapshotAt ? Date.parse(latestSnapshotAt) : NaN;
  const latestSnapshotStale = Number.isFinite(latestSnapshotMs) && now - latestSnapshotMs > SNAPSHOT_STALE_AFTER;
  const [, tickSnapshotFreshness] = useState(0);
  useEffect(() => {
    if (!latestSnapshotAt || !Number.isFinite(latestSnapshotMs) || latestSnapshotStale) return;
    const timeout = window.setTimeout(
      () => tickSnapshotFreshness((value) => value + 1),
      Math.max(0, latestSnapshotMs + SNAPSHOT_STALE_AFTER - now + 1),
    );
    return () => window.clearTimeout(timeout);
  }, [latestSnapshotAt, latestSnapshotMs, latestSnapshotStale, now]);
  // Edges by relation per Repository, counted client-side from the scope overview graph.
  const graph = useLoad(() => loadEdges(scope), [scope, loadEdges, rev, reload], true, [scope, loadEdges]);
  const edges = graph.data && edgesByRepo(graph.data);
  const labels = bs.map(weekOf);
  const col = (f: (b: Bucket) => number | undefined) => column(bs, f);

  const machines = fleet?.machines ?? [];
  const runners = machines.flatMap((m) => m.runners ?? []);
  const online = runners.filter((r) => r.status !== 'offline').length;
  const p = fleet?.pipelines;
  const finished = p ? p.passed + p.failed : 0;
  const withHealth = machines.filter((m) => Object.keys(m.health ?? {}).length > 0);
  const pct = (v?: number) => (v === undefined ? undefined : Math.round(v * 100));

  // Each tile's delta is the last week against the one before, and its sparkline the range's weeks.
  const fr = col((b) => b.frontierSize);
  const bl = col((b) => b.blocked);
  const pass = col((b) => (b.ciPassRate === undefined ? undefined : b.ciPassRate * 100));
  const merged = col((b) => b.merged);
  const live = col((b) => b.runnersOnline);
  const openPr = col((b) => b.openPullRequests);
  const change = (vs: number[]) => (vs.length > 1 ? vs[vs.length - 1] - vs[vs.length - 2] : null);
  const passNow = hist.data?.summary?.ciPassRate;
  const delta =(v: number | null, goodUp: boolean, unit = 'vs last wk') =>
    v === null ? (
      <span {...stylex.props(s.delta, s.flat)}>no history yet</span>
    ) : (
      <span {...stylex.props(s.delta, v === 0 ? s.flat : v > 0 === goodUp ? s.good : s.bad)}>
        {v > 0 ? '+' : v < 0 ? '-' : '±'}
        {Math.abs(v)} {unit}
      </span>
    );
  const tiles: { id: string; label: string; value: React.ReactNode; row: React.ReactNode; drill: () => void }[] = st
    ? [
        { id: 'ready', label: 'Ready', value: st.frontierSize, row: <>{delta(change(fr), true)}<Spark values={fr} /></>, drill: () => onDrill?.('frontier') },
        { id: 'blocked', label: 'Blocked', value: st.blocked, row: <>{delta(change(bl), false)}<Spark values={bl} /></>, drill: () => onDrill?.('Issue', 'Blocked') },
        {
          id: 'runners',
          label: 'Runners online',
          value: fleet ? (
            <>
              {online}
              <span {...stylex.props(x.n)}> / {runners.length}</span>
            </>
          ) : (
            '-'
          ),
          row: live.length ? (
            <>
              {delta(change(live), true)}
              <Spark values={live} />
            </>
          ) : (
            <span {...stylex.props(s.delta, runners.length - online ? s.bad : s.flat)}>{fleet ? `${runners.length - online} offline · fleet-wide` : 'loading fleet'}</span>
          ),
          drill: () => onDrill?.('Runner'),
        },
        {
          id: 'pass',
          label: 'Pipeline pass',
          value: passNow !== undefined ? `${Math.round(passNow * 100)}%` : finished ? `${Math.round((p!.passed / finished) * 100)}%` : 'no runs',
          row: pass.length ? (
            <>
              {delta(change(pass), true, 'pt vs last wk')}
              <Spark values={pass} />
            </>
          ) : (
            <span {...stylex.props(s.delta, s.flat)}>latest run per workflow</span>
          ),
          drill: () => onDrill?.('Pipeline'),
        },
        {
          id: 'prs',
          label: 'Open PullRequests',
          value: countOf(st.openWork, 'PullRequest'),
          row: openPr.length ? (
            <>
              {delta(change(openPr), false)}
              <Spark values={openPr} />
            </>
          ) : merged.length ? (
            <>
              <span {...stylex.props(s.delta, s.flat)}>{merged[merged.length - 1]} merged last wk</span>
              <Spark values={merged} />
            </>
          ) : (
            delta(null, false)
          ),
          drill: () => onDrill?.('PullRequest'),
        },
      ]
    : [];

  // A history chart: its error, loading and missing-data states, then the chart. values are the
  // columns it needs; snapshot columns are empty on a scoped view or before the snapshots began.
  const historyState = (values: number[][], snapshot: boolean, draw: () => React.ReactNode) =>
    hist.error ? (
      <Failed what="history" error={hist.error} retry={() => setRev((r) => r + 1)} />
    ) : !hist.data ? (
      <Skeleton rows={4} label="Loading history" />
    ) : values.some((v) => v.length < 2) ? (
      <NotAvailable
        why={
          snapshot && scope
            ? `Frontier and blocked history are recorded for All workspaces only, not per scope (${scopeTitle}).`
            : snapshot
              ? 'The hourly snapshots began too recently to cover two weeks of this range.'
              : 'Fewer than two weeks of history in this range.'
        }
        fix="History fills in week by week."
      />
    ) : (
      draw()
    );

  return (
    <>
      {error && <Failed what="the graph counts" error={error} />}
      {!st && !error && <Skeleton rows={3} label="Loading dashboards" />}
      {st && (
        <section {...stylex.props(s.stats)} aria-label="Headline numbers">
          {tiles.map((tl) => (
            <button key={tl.id} type="button" onClick={tl.drill} {...stylex.props(s.tile)} aria-label={`${tl.label}: open the list`}>
              <span {...stylex.props(x.caps, s.capsBlock)}>{tl.label}</span>
              <span {...stylex.props(s.v)}>
                <b {...stylex.props(s.vb)}>{tl.value}</b>
              </span>
              <span {...stylex.props(s.row2)}>{tl.row}</span>
            </button>
          ))}
        </section>
      )}
      <ViewHead
        title="Dashboards"
        sub={`${scopeTitle} · last ${weeks} weeks. Every tile opens its list; machine marks open their packet.`}
        actions={<Seg label="Time range" value={weeks} onChange={setWeeks} options={RANGES.map((r) => ({ value: r.value, label: r.label }))} />}
      />
      {hist.data && (
        <p
          title={latestSnapshotAt && Number.isFinite(latestSnapshotMs) ? `Latest global snapshot at ${new Date(latestSnapshotMs).toISOString()}` : undefined}
          {...stylex.props(latestSnapshotStale ? s.sampleStale : s.sample, s.wide)}
        >
          {scope
            ? 'Snapshot history unavailable for this scope.'
            : !latestSnapshotAt || !Number.isFinite(latestSnapshotMs)
              ? 'No global snapshot sample available.'
              : `${latestSnapshotStale ? 'Global snapshot stale' : 'Latest global sample'} · ${ago(latestSnapshotAt, now)}`}
        </p>
      )}
      <div {...stylex.props(s.charts)}>
        <Chart
          id="throughput"
          title="Throughput"
          question={`Items closed per week${hist.data?.summary ? `, ${hist.data.summary.throughput.toFixed(1)} on average` : ''}. Is delivery speeding up?`}
          legend={
            bs.length > 1 && (
              <Legend label="Throughput legend">
                <LegendItem>{swatch('var(--cat-1)', 'line')}Items closed</LegendItem>
                <LegendItem>{swatch('var(--cat-2)', 'line')}PullRequests merged</LegendItem>
              </Legend>
            )
          }
        >
          {historyState([col((b) => b.closed), merged], false, () => (
            <LineChart
              label="Items closed and PullRequests merged per week"
              labels={labels}
              series={[
                { name: 'closed', values: col((b) => b.closed), color: 'var(--cat-1)', area: true },
                { name: 'merged', values: merged, color: 'var(--cat-2)' },
              ]}
              yTitle="items per week"
              xTitle="week of"
            />
          ))}
        </Chart>
        <Chart
          id="openblocked"
          title="Opened vs blocked"
          question="Items opened each week against the blocked count at week's end."
          legend={
            bs.length > 1 && (
              <Legend label="Opened vs blocked legend">
                <LegendItem>{swatch('var(--info)', 'line')}Opened</LegendItem>
                <LegendItem>{swatch('var(--danger)', 'dash')}Blocked (dashed)</LegendItem>
              </Legend>
            )
          }
        >
          {historyState([col((b) => b.opened), bl], true, () => (
            <LineChart
              label="Items opened and blocked per week"
              labels={labels}
              series={[
                { name: 'opened', values: col((b) => b.opened), color: 'var(--info)' },
                { name: 'blocked', values: bl, color: 'var(--danger)', dash: true },
              ]}
              yTitle="items"
              xTitle="week of"
            />
          ))}
        </Chart>
        <Chart id="frontier" title="Ready frontier size" question="Items with zero open blockers, at each week's end.">
          {historyState([fr], true, () => (
            <LineChart label="Ready frontier size per week" labels={labels} series={[{ name: 'ready', values: fr, color: 'var(--success)', area: true }]} yTitle="ready items" xTitle="week of" />
          ))}
        </Chart>
        <Chart
          id="queue"
          title="Runner queue depth per Machine"
          question="Jobs waiting now, per machine. Hourly history is not recorded yet."
          legend={machines.length > 0 && <Legend label="Queue legend"><LegendItem>{swatch('var(--cat-1)')}Queued jobs</LegendItem></Legend>}
        >
          {machines.length ? (
            <BarChart
              label="Queued jobs per machine"
              labels={machines.map((m) => m.machine.title)}
              series={[{ name: 'queued', values: machines.map((m) => Object.values(m.queued ?? {}).reduce((a, b) => a + b, 0)), color: 'var(--cat-1)' }]}
              yTitle="jobs queued"
              xTitle="Machine"
            />
          ) : (
            <NotAvailable why="No machines are enrolled." fix="Enroll a machine with the fleet agent (rice-observe enroll)." />
          )}
        </Chart>
        <Chart
          id="pipes"
          title="Pipeline pass and fail"
          question="Runs per week: passes above the line, failures below."
          legend={
            bs.some((b) => b.pipelinesPassed + b.pipelinesFailed > 0) && (
              <Legend label="Pipeline legend">
                <LegendItem>{swatch('var(--success)')}Pass (above zero)</LegendItem>
                <LegendItem>{swatch('var(--danger)')}Fail (below zero)</LegendItem>
              </Legend>
            )
          }
        >
          {hist.error ? (
            <Failed what="history" error={hist.error} retry={() => setRev((r) => r + 1)} />
          ) : !hist.data ? (
            <Skeleton rows={4} label="Loading history" />
          ) : bs.some((b) => b.pipelinesPassed + b.pipelinesFailed > 0) ? (
            <BarChart
              mode="diverge"
              label="Pipeline passes and failures"
              labels={labels}
              series={[
                { name: 'pass', values: bs.map((b) => b.pipelinesPassed), color: 'var(--success)' },
                { name: 'fail', values: bs.map((b) => b.pipelinesFailed), color: 'var(--danger)' },
              ]}
              yTitle="runs"
              xTitle="week of"
            />
          ) : (
            <NotAvailable why="No pipeline run finished in this range." fix="CI reports arrive through /api/ingest/ci or a forge sync." />
          )}
        </Chart>
        <Chart
          id="edges"
          title="Dependency edges by relation, per Repository"
          question="Stacked edge counts; which repositories carry the most coupling?"
          legend={
            !!edges?.repos.length && (
              <Legend label="Edges legend">
                {REL.map((r, j) => (
                  <LegendItem key={r}>
                    {swatch(`var(--cat-${j + 1})`, 'bar')}
                    {r}
                    {j === 0 ? ' (bottom)' : ''}
                  </LegendItem>
                ))}
              </Legend>
            )
          }
        >
          {graph.error ? (
            <Failed what="the dependency graph" error={graph.error} retry={() => setRev((r) => r + 1)} />
          ) : !edges ? (
            <Skeleton rows={4} label="Loading edges" />
          ) : edges.repos.length ? (
            <BarChart
              mode="stack"
              label="Dependency edges by relation per Repository"
              labels={edges.repos}
              series={REL.map((r, j) => ({ name: r, values: edges.counts[j], color: `var(--cat-${j + 1})` }))}
              yTitle="edges"
              xTitle="Repository"
            />
          ) : (
            <NotAvailable why={`No dependency edges between items of a Repository in ${scopeTitle}.`} fix="Link items (blocks, depends-on, implements) in the Graph view or sync a forge." />
          )}
        </Chart>
        <Chart
          id="machines"
          title="Machine CPU, memory, disk"
          question="Current use; bars turn amber at 70% and red at 85%."
          wide
          legend={
            withHealth.length > 0 && (
              <Legend label="Meter legend">
                <LegendItem>{swatch('var(--success)')}Healthy under 70%</LegendItem>
                <LegendItem>{swatch('var(--warn)')}Watch 70 to 84%</LegendItem>
                <LegendItem>{swatch('var(--danger)')}At limit 85% and over</LegendItem>
              </Legend>
            )
          }
        >
          {withHealth.length ? (
            <div>
              {withHealth.map((m) => {
                const freshness = metricFreshness(m, now);
                return (
                  <button key={m.machine.id} type="button" onClick={() => onOpen?.(m.machine)} {...stylex.props(s.mrow)} aria-label={`${m.machine.title}: ${freshness.label}; open its packet`}>
                    <span>
                      <b {...stylex.props(x.mono)}>{m.machine.title}</b>
                      <small title={freshness.title} {...stylex.props(freshness.stale ? s.sampleStale : s.sample)}>{freshness.label}</small>
                    </span>
                    {(
                      [
                        ['CPU', pct(m.health?.cpu)],
                        ['Mem', pct(m.health?.mem)],
                        [m.health?.disk !== undefined ? 'Disk' : 'IO', pct(m.health?.disk ?? m.health?.io)],
                      ] as const
                    ).map(([l, v]) => (
                      <span key={l} {...stylex.props(s.meters)}>
                        <span>{l}</span>
                        {v === undefined ? <span>-</span> : <Meter value={v} label={`${m.machine.title} ${l} ${v} percent, ${LEVEL_WORD[level(v)]}`} />}
                        <b data-dynamic-value {...stylex.props(s.mv)}>{v === undefined ? '' : `${v}%`}</b>
                      </span>
                    ))}
                  </button>
                );
              })}
            </div>
          ) : (
            <NotAvailable why="No machine reports CPU, memory or disk: health comes from the metrics backend's collector." fix="Configure metrics" href="#/config" />
          )}
        </Chart>
        <Chart id="gauges" title="Machine health" question="Worst of CPU, memory and disk per Machine; ticks mark 70 and 85." wide>
          {withHealth.length ? (
            <div {...stylex.props(s.gauges)}>
              {withHealth.map((m) => {
                const worst = Math.max(...[m.health?.cpu, m.health?.mem, m.health?.disk ?? m.health?.io].filter((v): v is number => v !== undefined).map((v) => Math.round(v * 100)));
                const lv = level(worst);
                const rs = m.runners ?? [];
                const freshness = metricFreshness(m, now);
                return (
                  <button key={m.machine.id} type="button" onClick={() => onOpen?.(m.machine)} {...stylex.props(s.gauge)} aria-label={`${m.machine.title} health, ${freshness.label}: open its packet`}>
                    <Gauge value={worst} label="worst" size={108} />
                    <span>
                      <Status tone={m.healthy ? LEVEL_TONE[lv] : 'blocked'} word={m.healthy ? LEVEL_WORD[lv] : 'Down'} />
                      <ul {...stylex.props(s.gaugeList)}>
                        <li>
                          <b {...stylex.props(x.mono)}>{m.machine.title}</b>
                        </li>
                        <li title={freshness.title} {...stylex.props(freshness.stale ? s.sampleStale : s.sample)}>
                          {freshness.label}
                        </li>
                        <li>{(m.capabilities ?? []).join(', ') || 'observe only'}</li>
                        <li>
                          Runners on it: <b {...stylex.props(s.mv)}>{rs.filter((r) => r.status !== 'offline').length} of {rs.length}</b>
                        </li>
                      </ul>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <NotAvailable why="No machine reports health yet." fix="Configure metrics" href="#/config" />
          )}
        </Chart>
      </div>
      {st && (
        <section {...stylex.props(s.panel)} aria-labelledby="h-incidents">
          <div {...stylex.props(s.panelH)}>
            <h2 id="h-incidents" {...stylex.props(s.h2)}>
              Incidents and SLOs
            </h2>
            <p {...stylex.props(s.q)}>Open incidents, response times and the error budget left per SLO.</p>
          </div>
          <div {...stylex.props(s.stats, s.inset)}>
            {(
              [
                ['Open incidents', String(st.openIncidents ?? 0), () => onDrill?.('incidents')],
                ['MTTA', minutes(st.mttaSeconds ?? 0), () => onDrill?.('incidents')],
                ['MTTR', minutes(st.mttrSeconds ?? 0), () => onDrill?.('incidents')],
                ['On call', st.onCall || 'nobody', () => onDrill?.('config')],
              ] as const
            ).map(([l, v, go]) => (
              <button key={l} type="button" onClick={go} {...stylex.props(s.tile)}>
                <span {...stylex.props(x.caps, s.capsBlock)}>{l}</span>
                <span {...stylex.props(s.v)}>
                  <b {...stylex.props(s.vb)}>{v}</b>
                </span>
              </button>
            ))}
          </div>
          {st.errorBudgets.length === 0 ? (
            <NotAvailable why="No SLOs are configured, so there is no error budget to show." fix="Add slos: to the config" href="#/config" />
          ) : (
            st.errorBudgets.map((b) => {
              const left = Math.round(b.remaining * 100);
              const sampleTime = b.observedAt && Number.isFinite(Date.parse(b.observedAt)) ? b.observedAt : undefined;
              return (
                <div key={b.slo} {...stylex.props(s.slo)}>
                  <span>
                    <b {...stylex.props(x.mono)}>{b.slo}</b> target {b.target}
                    <small
                      title={sampleTime ? `Error budget sample observed at ${new Date(sampleTime).toISOString()}` : undefined}
                      {...stylex.props(s.sample)}
                    >
                      {b.sampleTimeStatus === 'invalid'
                        ? 'Invalid sample time'
                        : !sampleTime
                          ? 'Sample time unavailable'
                          : `SLO sample · ${ago(sampleTime, now)}`}
                    </small>
                  </span>
                  <Meter value={100 - left} label={`${b.slo} error budget ${left} percent left`} />
                  <b {...stylex.props(s.mv)}>{left}% left</b>
                </div>
              );
            })
          )}
        </section>
      )}
      <Hints
        items={[
          [['/'], 'search'],
          [[], 'Hover a chart for exact values; every chart is readable without hover.'],
        ]}
      />
    </>
  );
}
