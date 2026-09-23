import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { t } from '../tokens/tokens.stylex';
import { bp } from '../ui/media.stylex';
import { countOf, getMetricsRange, MetricsNotConfigured, type FleetHealth, type Item, type Stats, type VMMatrix } from '../lib/api';
import { useLoad } from '../lib/useLoad';
import { BarChart, Gauge, LEVEL_TONE, LEVEL_WORD, LineChart, Meter, Spark, level } from '../ui/charts';
import { Icon } from '../ui/Icon';
import { Failed, Hints, Legend, LegendItem, Seg, Skeleton, Status, ViewHead, x } from '../ui/kit';

// Dashboards (docs/design/od/unified/DESIGN.md section 6, dashboards.html): the hairline stat strip
// (Ready, Blocked, Runners online, Pipeline pass, Open PullRequests), each with its delta and sparkline
// where history exists; the 4w/12w/26w range; the eight charts; then the incident and SLO numbers.
// Graph counts and the fleet come from /api/stats and /api/fleet (no metrics backend needed); history
// comes from the VictoriaMetrics range API over the /metrics gauges. A chart whose data the API does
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
  vb: { fontSize: t.fs5, lineHeight: 1, fontWeight: t.fwAnnounce, letterSpacing: t.trackDisplay, fontVariantNumeric: 'tabular-nums' },
  row2: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: t.sp4, marginTop: t.sp3, minHeight: '24px' },
  delta: { fontSize: t.fs1, fontWeight: t.fwEmph, whiteSpace: 'nowrap' },
  good: { color: t.success },
  bad: { color: t.danger },
  flat: { color: t.fg3 },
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
const DAY = 86_400;

// A range query's first series as day labels and values (a missing series is empty).
export function daily(m: VMMatrix): { labels: string[]; values: number[] } {
  const r = m.data?.result?.[0];
  const fmt = (ts: number) => new Date(ts * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return { labels: (r?.values ?? []).map(([ts]) => fmt(ts)), values: (r?.values ?? []).map(([, v]) => Math.round(Number(v))) };
}

// History is fetched per range: the frontier size and the open work count, daily, as the /metrics
// gauges were scraped. last_over_time keeps a day that has any sample, so sparse scraping still draws.
// Both are fleet-wide gauges, so they show for All workspaces only.
type History = { frontier: ReturnType<typeof daily>; open: ReturnType<typeof daily> } | 'unconfigured';
const FRONTIER = 'last_over_time(rice_observe_frontier_size[1d])';
const OPEN = 'sum(last_over_time(rice_observe_nodes_by_status{status=~"open|in-progress|in-review|claimed|blocked"}[1d]))';
async function loadHistory(weeks: number, range: typeof getMetricsRange): Promise<History> {
  try {
    const [f, o] = await Promise.all([range(FRONTIER, weeks * 7 * DAY, DAY), range(OPEN, weeks * 7 * DAY, DAY)]);
    return { frontier: daily(f), open: daily(o) };
  } catch (e) {
    if (e instanceof MetricsNotConfigured) return 'unconfigured';
    throw e;
  }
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

export function Dashboards({
  stats: st,
  error,
  fleet,
  scopeTitle = 'All workspaces',
  scoped = false,
  onDrill,
  onOpen,
  range = getMetricsRange,
}: {
  stats: Stats | null;
  error?: string | null;
  fleet?: FleetHealth | null;
  scopeTitle?: string;
  scoped?: boolean;
  onDrill?: (view: string, filter?: string) => void;
  onOpen?: (it: Item) => void;
  range?: typeof getMetricsRange;
}) {
  const [weeks, setWeeksState] = useState<Weeks>(() => (localStorage.getItem('rice.weeks') as Weeks) || '12');
  const setWeeks = (w: Weeks) => {
    localStorage.setItem('rice.weeks', w);
    setWeeksState(w);
  };
  const [rev, setRev] = useState(0);
  const hist = useLoad(() => loadHistory(Number(weeks), range), [weeks, range, rev], true);
  const h = hist.data && hist.data !== 'unconfigured' ? hist.data : null;

  const machines = fleet?.machines ?? [];
  const runners = machines.flatMap((m) => m.runners ?? []);
  const online = runners.filter((r) => r.status !== 'offline').length;
  const p = fleet?.pipelines;
  const finished = p ? p.passed + p.failed : 0;
  const withHealth = machines.filter((m) => Object.keys(m.health ?? {}).length > 0);
  const pct = (v?: number) => (v === undefined ? undefined : Math.round(v * 100));

  // Ready's delta and sparkline come from the frontier history (fleet-wide, so unscoped only).
  const fr = !scoped && h ? h.frontier.values : [];
  const weekAgo = fr.length > 7 ? fr[fr.length - 1] - fr[fr.length - 8] : null;
  const delta = (v: number | null, goodUp: boolean, unit = 'vs last wk') =>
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
        { id: 'ready', label: 'Ready', value: st.frontierSize, row: <>{delta(weekAgo, true)}<Spark values={fr.slice(-14)} /></>, drill: () => onDrill?.('frontier') },
        { id: 'blocked', label: 'Blocked', value: st.blocked, row: delta(null, false), drill: () => onDrill?.('Issue', 'Blocked') },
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
          row: <span {...stylex.props(s.delta, runners.length - online ? s.bad : s.flat)}>{fleet ? `${runners.length - online} offline · fleet-wide` : 'loading fleet'}</span>,
          drill: () => onDrill?.('Runner'),
        },
        {
          id: 'pass',
          label: 'Pipeline pass',
          value: finished ? `${Math.round((p!.passed / finished) * 100)}%` : 'no runs',
          row: <span {...stylex.props(s.delta, s.flat)}>latest run per workflow</span>,
          drill: () => onDrill?.('Pipeline'),
        },
        { id: 'prs', label: 'Open PullRequests', value: countOf(st.openWork, 'PullRequest'), row: delta(null, false), drill: () => onDrill?.('PullRequest') },
      ]
    : [];

  const vmMissing = hist.data === 'unconfigured';
  const historyState = (draw: () => React.ReactNode) =>
    scoped ? (
      <NotAvailable why={`History is recorded for All workspaces only; it does not follow the scope (${scopeTitle}) yet.`} fix="Needs scoped history series from the backend." />
    ) : vmMissing ? (
      <NotAvailable why="No metrics backend is configured, so no history is recorded." fix="Set RICE_VM_URL to a VictoriaMetrics URL" href="#/config" />
    ) : hist.error ? (
      <Failed what="history" error={hist.error} retry={() => setRev((r) => r + 1)} />
    ) : !h ? (
      <Skeleton rows={4} label="Loading history" />
    ) : h.frontier.values.length < 2 ? (
      <NotAvailable why="The metrics backend has fewer than two daily samples in this range." fix="History fills in as the /metrics gauges are scraped." />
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
      <div {...stylex.props(s.charts)}>
        <Chart id="throughput" title="Throughput" question="Items closed per week. Is delivery speeding up?">
          <NotAvailable why="The API serves no closed-per-week series: item close times are not snapshotted." fix="Needs a stats-history op (closed per week) from the backend." />
        </Chart>
        <Chart
          id="openblocked"
          title="Open vs blocked"
          question="All open items, daily. Blocked history is not recorded yet."
          legend={h && !scoped && h.open.values.length > 1 && <Legend label="Open vs blocked legend"><LegendItem>{swatch('var(--info)', 'line')}Open</LegendItem></Legend>}
        >
          {historyState(() => (h!.open.values.length > 1 ? <LineChart label="Open items per day" labels={h!.open.labels} series={[{ name: 'open', values: h!.open.values, color: 'var(--info)' }]} yTitle="items" xTitle="day" /> : <NotAvailable why="No open-work samples in this range." />))}
        </Chart>
        <Chart id="frontier" title="Ready frontier size" question="Items with zero open blockers, daily.">
          {historyState(() => (
            <LineChart label="Ready frontier size per day" labels={h!.frontier.labels} series={[{ name: 'ready', values: h!.frontier.values, color: 'var(--success)', area: true }]} yTitle="ready items" xTitle="day" />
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
          question="Latest run of each workflow: passes above the line, failures below."
          legend={
            finished > 0 && (
              <Legend label="Pipeline legend">
                <LegendItem>{swatch('var(--success)')}Pass (above zero)</LegendItem>
                <LegendItem>{swatch('var(--danger)')}Fail (below zero)</LegendItem>
              </Legend>
            )
          }
        >
          {finished > 0 ? (
            <BarChart
              mode="diverge"
              label="Pipeline passes and failures"
              labels={['latest']}
              series={[
                { name: 'pass', values: [p!.passed], color: 'var(--success)' },
                { name: 'fail', values: [p!.failed], color: 'var(--danger)' },
              ]}
              yTitle="runs"
              xTitle="per-day runs are not recorded yet"
            />
          ) : (
            <NotAvailable why="No pipeline run has finished yet, and per-day run history is not served." fix="CI reports arrive through /api/ingest/ci." />
          )}
        </Chart>
        <Chart id="edges" title="Dependency edges by relation, per Repository" question="Which repositories carry the most coupling?">
          <NotAvailable why="The API serves no edge counts by relation and Repository." fix="Needs an edges-by-relation breakdown in /api/stats from the backend." />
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
              {withHealth.map((m) => (
                <button key={m.machine.id} type="button" onClick={() => onOpen?.(m.machine)} {...stylex.props(s.mrow)} aria-label={`${m.machine.title}: open its packet`}>
                  <b {...stylex.props(x.mono)}>{m.machine.title}</b>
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
                      <b {...stylex.props(s.mv)}>{v === undefined ? '' : `${v}%`}</b>
                    </span>
                  ))}
                </button>
              ))}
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
                return (
                  <button key={m.machine.id} type="button" onClick={() => onOpen?.(m.machine)} {...stylex.props(s.gauge)} aria-label={`${m.machine.title} health: open its packet`}>
                    <Gauge value={worst} label="worst" size={108} />
                    <span>
                      <Status tone={m.healthy ? LEVEL_TONE[lv] : 'blocked'} word={m.healthy ? LEVEL_WORD[lv] : 'Down'} />
                      <ul {...stylex.props(s.gaugeList)}>
                        <li>
                          <b {...stylex.props(x.mono)}>{m.machine.title}</b>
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
              return (
                <div key={b.slo} {...stylex.props(s.slo)}>
                  <span>
                    <b {...stylex.props(x.mono)}>{b.slo}</b> target {b.target}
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
