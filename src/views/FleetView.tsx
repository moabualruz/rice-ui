import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { t } from '../tokens/tokens.stylex';
import { enroll as enrollMachine, getKind, getPipelineRuns, type FleetHealth, type Item, type PipelineRuns, type Whoami } from '../lib/api';
import { ago, shortId, statusOf } from '../lib/status';
import { runnerStatusOf } from '../lib/runnerStatus';
import { gib } from './FleetTables';
import { useLoad } from '../lib/useLoad';
import { useTimeLabelClock } from './useMetricFreshnessClock';
import { LEVEL_TONE, LEVEL_WORD, Meter, level } from '../ui/charts';
import { Icon } from '../ui/Icon';
import { Badge, Button, Empty, Failed, Legend, LegendItem, LegendTitle, Skeleton, Status, ViewHead, tb, x } from '../ui/kit';

// FleetView is the fleet's own pages (DESIGN.md nav group Fleet), not the work table: Machines with
// health meters, runners, queue, agent version and drift and the machine's measured facts, plus the
// Enroll dialog; Runners with their machine, state, queue, current job and pool; Pipelines with their
// state, their recent runs and the latest-run counts. Every row opens its packet in the drawer. Numbers the API does not
// serve say so.
type Machine = FleetHealth['machines'] extends (infer M)[] | null | undefined ? M : never;

const s = stylex.create({
  meter: { display: 'grid', gridTemplateColumns: 'minmax(40px, 1fr) 38px', gap: t.sp3, alignItems: 'center', fontSize: t.fs1 },
  health: { display: 'grid', gridTemplateColumns: '30px minmax(48px, 1fr) 36px minmax(64px, auto)', rowGap: t.sp1, columnGap: t.sp3, alignItems: 'center', fontSize: t.fs1, color: t.fg2, minWidth: '220px' },
  sampleStale: { color: t.danger, fontWeight: t.fwEmph, whiteSpace: 'nowrap' },
  nowrap: { whiteSpace: 'nowrap' },
  mv: { color: t.fg, textAlign: 'end', fontVariantNumeric: 'tabular-nums', fontWeight: t.fwEmph },
  drift: { color: t.warn, fontSize: t.fs1 },
  panel: { marginBottom: t.sp8, maxWidth: '720px' },
  form: { display: 'flex', flexWrap: 'wrap', gap: t.sp4, alignItems: 'flex-end', marginTop: t.sp5 },
  field: { display: 'grid', gap: t.sp2, fontSize: t.fs1, color: t.fg2 },
  h2: { margin: 0, fontFamily: t.fontDisplay, fontSize: t.fs3, fontWeight: t.fwAnnounce },
  p: { marginTop: t.sp3, marginBottom: 0, color: t.fg2, fontSize: t.fs1 },
  pre: {
    marginTop: t.sp4,
    marginBottom: 0,
    padding: t.sp5,
    borderRadius: t.rMd,
    backgroundColor: t.surfaceSunk,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    fontFamily: t.fontMono,
    fontSize: '12px',
    lineHeight: 1.7,
    color: t.fg,
    overflowX: 'auto',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
  },
  alert: { color: t.danger, fontSize: t.fs1, marginTop: t.sp4, marginBottom: 0 },
  icon: { color: t.fg3 },
  cell: { display: 'flex', alignItems: 'center', gap: t.sp3, minWidth: 0 },
  runs: { display: 'flex', gap: t.sp2, margin: 0, padding: 0, listStyle: 'none' },
  run: { display: 'inline-flex' },
});

const pct = (v?: number) => (v === undefined ? undefined : Math.round(v * 100));
// Two rollup periods tolerate one missed 1m collection; vmagent scrapes every 30s.
const METRIC_STALE_AFTER = 2 * 60 * 1000;

// HealthCell stacks CPU, memory and disk (or IO) meters in one cell; a metric not reported reads "-".
function HealthCell({ m, now }: { m: Machine; now: number }) {
  const h = m.health ?? {};
  const rows = [
    ['CPU', pct(h.cpu), 'cpu'],
    ['Mem', pct(h.mem), 'mem'],
    [h.disk !== undefined ? 'Disk' : 'IO', pct(h.disk ?? h.io), h.disk !== undefined ? 'disk' : 'io'],
  ] as const;
  if (rows.every(([, v]) => v === undefined)) return <span {...stylex.props(x.muted)}>no metrics</span>;
  return (
    <span {...stylex.props(s.health)}>
      {rows.map(([l, v, key]) => {
        const observedAt = m.healthObservedAt?.[key];
        const sampleMs = observedAt ? Date.parse(observedAt) : NaN;
        const stale = v !== undefined && Number.isFinite(sampleMs) && now - sampleMs > METRIC_STALE_AFTER;
        return (
          <span key={l} style={{ display: 'contents' }}>
            <span>{l}</span>
            {v === undefined ? <span /> : <Meter value={v} label={`${m.machine.title} ${l} ${v} percent, ${LEVEL_WORD[level(v)]}`} />}
            <b {...stylex.props(s.mv)}>{v === undefined ? '-' : `${v}%`}</b>
            {v === undefined ? <span /> : observedAt && Number.isFinite(sampleMs) ? (
              <time dateTime={new Date(sampleMs).toISOString()} title={`Metric sample observed at ${new Date(sampleMs).toISOString()}`} {...stylex.props(stale ? s.sampleStale : x.muted)}>
                {stale ? 'Stale · ' : ''}{ago(observedAt, now)}
              </time>
            ) : <span {...stylex.props(x.muted)} title="Metric sample time unavailable">time unknown</span>}
          </span>
        );
      })}
    </span>
  );
}

// machineState is a machine's status mark: Down when not healthy, else the level of its worst meter.
function machineState(m: Machine) {
  const vals = [pct(m.health?.cpu), pct(m.health?.mem), pct(m.health?.disk ?? m.health?.io)].filter((v): v is number => v !== undefined);
  if (!m.healthy) return <Status tone="blocked" word={statusOf(m.machine).word} />;
  if (!vals.length) return <Status tone="ready" word="Up" />;
  const lv = level(Math.max(...vals));
  return <Status tone={LEVEL_TONE[lv]} word={LEVEL_WORD[lv]} />;
}

// loadPlaces is what a machine may serve: every Project and Workspace.
const loadPlaces = async () => (await Promise.all([getKind('Project'), getKind('Workspace')])).flat();

// names lists items by title (a machine's owners, what it serves).
const names = (items: Item[] | null | undefined) => (items ?? []).map((i) => i.title).join(', ');

function EnrollPanel({
  onClose,
  enroll,
  places,
  reload,
}: {
  onClose: () => void;
  enroll: (machine: string, serves: string) => Promise<{ token: string; machine: string; expiresAt: string; metricsKey?: string; install?: string }>;
  places: () => Promise<Item[]>;
  reload: number;
}) {
  const [machine, setMachine] = useState('');
  const [serves, setServes] = useState('');
  const [result, setResult] = useState<{ token: string; machine: string; expiresAt: string; metricsKey?: string; install?: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const { data: options } = useLoad(places, [places, reload]);
  // The server's own install command once enrolled (it knows its public URL and the metrics wiring);
  // before that, and from a server that sends none, the documented shape.
  const install =
    result?.install ||
    `rice-observe agent install --server ${location.origin} --machine ${machine.trim() || '<name>'} --token file:/dev/stdin${result?.metricsKey ? ` \\\n  --metrics-key ${result.metricsKey}` : ''} \\\n  --dep node_exporter --dep vmagent`;
  return (
    <section {...stylex.props(x.frame, s.panel)} aria-labelledby="enroll-h">
      <h2 id="enroll-h" {...stylex.props(s.h2)}>
        Enroll a machine
      </h2>
      <p {...stylex.props(s.p)}>Mints a one-time agent token for the machine. Re-enrolling revokes its old token.</p>
      {!result ? (
        <form
          {...stylex.props(s.form)}
          onSubmit={(e) => {
            e.preventDefault();
            setErr(null);
            enroll(machine.trim(), serves.trim())
              .then(setResult)
              .catch((er) => setErr(String(er).replace(/^Error: /, '')));
          }}
        >
          <label {...stylex.props(s.field)}>
            Machine name
            <input value={machine} onChange={(e) => setMachine(e.target.value)} placeholder="mkh-pc" {...stylex.props(x.input)} />
          </label>
          <label {...stylex.props(s.field)}>
            Serves
            <select value={serves} onChange={(e) => setServes(e.target.value)} {...stylex.props(x.select)}>
              <option value="">Nothing yet</option>
              {(options ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.kind}: {p.title}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="primary" disabled={!machine.trim()}>
            Enroll
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <p {...stylex.props(s.p)}>Then, on the machine, pipe the token it shows into:</p>
          <pre {...stylex.props(s.pre)} aria-label="Install command">
            {install}
          </pre>
        </form>
      ) : (
        <>
          <p {...stylex.props(s.p)}>
            Token for <b {...stylex.props(x.mono)}>{result.machine}</b>, shown once, valid until {result.expiresAt.slice(0, 10)}. Store it mode 600 on the machine, never in a repository.
          </p>
          <pre {...stylex.props(s.pre)} aria-label="Enrollment token">
            {result.token}
          </pre>
          <p {...stylex.props(s.p)}>On the machine, pipe the token into:</p>
          <pre {...stylex.props(s.pre)} aria-label="Install command">
            {install}
          </pre>
          <div {...stylex.props(s.form)}>
            <Button onClick={() => void navigator.clipboard?.writeText(install)}>
              <Icon name="i-copy" />
              Copy command
            </Button>
            <Button variant="ghost" onClick={onClose}>
              Done
            </Button>
          </div>
        </>
      )}
      {err && (
        <p role="alert" {...stylex.props(s.alert)}>
          {err}
        </p>
      )}
    </section>
  );
}

function Machines({
  fleet,
  onOpen,
  selectedId,
  now,
  enroll,
  places,
  me,
  reload,
}: {
  fleet: FleetHealth;
  onOpen?: (it: Item) => void;
  selectedId?: string;
  now: number;
  enroll: typeof enrollMachine;
  places: () => Promise<Item[]>;
  me?: Whoami | null;
  reload: number;
}) {
  const [enrolling, setEnrolling] = useState(false);
  // Enrolling mints a machine token, so in team and saas only an admin or owner may (CONTRACT.md role
  // matrix); the server refuses anyone else, so a member is shown why instead of a button that fails.
  const mayEnroll = !me || me.mode === 'solo' || (me.memberships ?? []).some((m) => m.role === 'admin' || m.role === 'owner');
  const machines = fleet.machines ?? [];
  const up = machines.filter((m) => m.healthy).length;
  return (
    <>
      <ViewHead
        title="Machines"
        sub={`${machines.length} machines, ${up} up. CPU, memory and disk come from the metrics backend; facts from the fleet agent.`}
        actions={
          mayEnroll && (
            <Button variant="primary" onClick={() => setEnrolling(true)}>
              <Icon name="i-plus" />
              Enroll machine
            </Button>
          )
        }
      />
      {!mayEnroll && (
        <Empty title="Enrolling is for admins">
          This {me?.mode} deployment lets admins and owners enroll machines and onboard projects, since both mint credentials. Ask one of them to enroll a machine.
        </Empty>
      )}
      {enrolling && <EnrollPanel onClose={() => setEnrolling(false)} enroll={enroll} places={places} reload={reload} />}
      {machines.length === 0 ? (
        <Empty title="No machines enrolled">Enroll a machine and install the fleet agent on it; it reports its health, runners and facts here.</Empty>
      ) : (
        <table {...stylex.props(tb.table)} aria-label="Machines">
          <thead>
            <tr>
              {(
                [
                  ['Machine'],
                  ['Owner', tb.hideMd],
                  ['Serves', tb.hideMd],
                  ['Status'],
                  ['Health', tb.hideSm],
                  ['Runners', null, true],
                  ['Agent', tb.hideMd],
                  ['Facts', tb.hideMd],
                  ['Last seen', tb.hideSm, true],
                ] as const
              ).map(([h, hide, r]) => (
                <th key={h} scope="col" {...stylex.props(tb.th, hide, r && tb.r)}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {machines.map((m) => {
              const rs = m.runners ?? [];
              const f = m.facts;
              const queued = Object.values(m.queued ?? {}).reduce((a, b) => a + b, 0);
              return (
                <tr key={m.machine.id} tabIndex={0} aria-selected={m.machine.id === selectedId} onClick={() => onOpen?.(m.machine)} onKeyDown={(e) => e.key === 'Enter' && onOpen?.(m.machine)} {...stylex.props(tb.row, m.machine.id === selectedId && tb.on)}>
                  <td {...stylex.props(tb.td)}>
                    <div {...stylex.props(s.cell, tb.t1, s.nowrap)}>
                      <Icon name="k-Machine" xstyle={s.icon} />
                      <span {...stylex.props(x.mono)}>{m.machine.title}</span>
                    </div>
                    <div {...stylex.props(tb.t2)}>{(m.capabilities ?? []).join(', ') || 'observe only'}</div>
                  </td>
                  <td {...stylex.props(tb.td, tb.hideMd)}>{names(m.owners) || <span {...stylex.props(x.muted)}>no owner</span>}</td>
                  <td {...stylex.props(tb.td, tb.hideMd)}>{names(m.serves) || <span {...stylex.props(x.muted)}>nothing yet</span>}</td>
                  <td {...stylex.props(tb.td, s.nowrap)}>{machineState(m)}</td>
                  <td {...stylex.props(tb.td, tb.hideSm)}>
                    <HealthCell m={m} now={now} />
                  </td>
                  <td {...stylex.props(tb.td, tb.r, tb.num)}>
                    {rs.filter((r) => runnerStatusOf(r, m.runnerState?.[r.id]).online).length}/{rs.length}
                    {queued > 0 && <div {...stylex.props(tb.t2)}>{queued} queued</div>}
                  </td>
                  <td {...stylex.props(tb.td, tb.hideMd)}>
                    {m.agent?.running ? <span {...stylex.props(x.mono)}>{m.agent.running}</span> : <span {...stylex.props(x.muted)}>no agent</span>}
                    {m.agent?.drift && <div {...stylex.props(s.drift)}>wants {m.agent.desired}</div>}
                  </td>
                  <td {...stylex.props(tb.td, tb.hideMd)}>
                    {f ? (
                      <span title={f.cpuModel}>
                        <div {...stylex.props(s.nowrap)}>
                          {f.cores} cores · {gib(f.memoryBytes)}
                        </div>
                        <div {...stylex.props(tb.t2, s.nowrap)}>
                          {f.os}/{f.arch}
                          {f.cpuMulti ? ` · CPU ${f.cpuMulti}` : ''}
                        </div>
                      </span>
                    ) : (
                      <span {...stylex.props(x.muted)}>not measured</span>
                    )}
                  </td>
                  <td {...stylex.props(tb.td, tb.r, tb.hideSm)}>{ago(m.lastSeen, now) || <span {...stylex.props(x.muted)}>never</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <Legend label="Machine legend">
        <LegendTitle>Meters</LegendTitle>
        <LegendItem>Healthy under 70%</LegendItem>
        <LegendItem>Watch 70 to 84%</LegendItem>
        <LegendItem>At limit 85% and over</LegendItem>
        <LegendItem>- no metric reported</LegendItem>
      </Legend>
    </>
  );
}

function Runners({ fleet, onOpen, selectedId, now }: { fleet: FleetHealth; onOpen?: (it: Item) => void; selectedId?: string; now: number }) {
  const rows = (fleet.machines ?? []).flatMap((m) => (m.runners ?? []).map((r) => ({ r, m, info: m.runnerState?.[r.id], queued: m.queued?.[r.id] ?? 0 })));
  const online = rows.filter(({ r, info }) => runnerStatusOf(r, info).online).length;
  const unreported = rows.filter(({ r, info }) => runnerStatusOf(r, info).unreported).length;
  const max = Math.max(4, ...rows.map((q) => q.queued));
  return (
    <>
      <ViewHead title="Runners" sub={`${rows.length} runners, ${online} online, ${unreported ? `${unreported} unreported, ` : ''}${rows.reduce((a, q) => a + q.queued, 0)} jobs queued.`} />
      {rows.length === 0 ? (
        <Empty title="No runners reported">A machine's fleet agent or runner manager reports its runners here.</Empty>
      ) : (
        <table {...stylex.props(tb.table)} aria-label="Runners">
          <thead>
            <tr>
              {(
                [
                  ['Runner'],
                  ['Machine', tb.hideSm],
                  ['Status'],
                  ['Queued'],
                  ['Job', tb.hideMd],
                  ['Pool', tb.hideMd],
                  ['Last seen', tb.hideSm, true],
                ] as const
              ).map(([h, hide, r]) => (
                <th key={h} scope="col" {...stylex.props(tb.th, hide, r && tb.r)}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ r, m, info, queued }) => {
              const st = runnerStatusOf(r, info);
              return (
                <tr key={r.id} tabIndex={0} aria-selected={r.id === selectedId} onClick={() => onOpen?.(r)} onKeyDown={(e) => e.key === 'Enter' && onOpen?.(r)} {...stylex.props(tb.row, r.id === selectedId && tb.on)}>
                  <td {...stylex.props(tb.td)}>
                    <div {...stylex.props(s.cell, tb.t1)}>
                      <Icon name="k-Runner" xstyle={s.icon} />
                      <span {...stylex.props(x.mono)}>{r.title}</span>
                    </div>
                    {info?.unit && <div {...stylex.props(tb.t2, x.mono)}>{info.unit}</div>}
                    {info?.labels?.length ? <div {...stylex.props(tb.t2)}>{info.labels.join(', ')}</div> : null}
                  </td>
                  <td {...stylex.props(tb.td, tb.hideSm)}>
                    <span {...stylex.props(x.mono)}>{m.machine.title}</span>
                  </td>
                  <td {...stylex.props(tb.td)}>
                    <Status tone={st.tone} word={st.word} why={st.unreported ? 'No manager report' : info?.offlineReason} />
                  </td>
                  <td {...stylex.props(tb.td)}>
                    <span {...stylex.props(s.meter)}>
                      <Meter value={(queued / max) * 100} label={`${r.title} ${queued} jobs queued`} flat />
                      <b {...stylex.props(s.mv)}>{queued}</b>
                    </span>
                  </td>
                  <td {...stylex.props(tb.td, tb.hideMd)}>
                    {!st.unreported && (info?.job?.name || info?.job?.repo) ? (
                      <>
                        <div>{info.job.repo}</div>
                        <div {...stylex.props(tb.t2)}>{[info.job.name, info.job.runId && `run ${info.job.runId}`].filter(Boolean).join(' · ')}</div>
                      </>
                    ) : (
                      <span {...stylex.props(x.muted)}>{st.unreported || r.status === 'busy' ? 'not reported' : r.status === 'idle' ? 'idle' : 'no active job'}</span>
                    )}
                  </td>
                  <td {...stylex.props(tb.td, tb.hideMd)}>
                    {info?.pool || info?.tier ? (
                      <>
                        <div {...stylex.props(x.mono)}>{[info.tier, info.pool].filter(Boolean).join(' / ')}</div>
                        {info.disk && <div {...stylex.props(tb.t2)}>{gib(info.disk.freeBytes)} free</div>}
                      </>
                    ) : (
                      <span {...stylex.props(x.muted)}>-</span>
                    )}
                  </td>
                  <td {...stylex.props(tb.td, tb.r, tb.hideSm)}>{ago(info?.lastSeen, now) || <span {...stylex.props(x.muted)}>-</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}

function Pipelines({ fleet, scope, onOpen, selectedId, runs, reload }: { fleet: FleetHealth; scope: string; onOpen?: (it: Item) => void; selectedId?: string; runs: (scope: string) => Promise<PipelineRuns[]>; reload: number }) {
  const [rev, setRev] = useState(0);
  const { data, error } = useLoad(() => runs(scope), [scope, runs, rev, reload], true, [scope, runs]);
  const p = fleet.pipelines;
  const finished = p.passed + p.failed;
  return (
    <>
      <ViewHead title="Pipelines" sub={`Latest run of each workflow: ${p.running} running, ${p.passed} passed, ${p.failed} failed${finished ? ` (${Math.round((p.passed / finished) * 100)}% pass)` : ''}.`} />
      {error ? (
        <Failed what="pipelines" error={error} retry={() => setRev((r) => r + 1)} />
      ) : !data ? (
        <Skeleton label="Loading pipelines" />
      ) : data.length === 0 ? (
        <Empty title="No pipelines">CI runs reported through /api/ingest/ci, or synced from a forge, appear here.</Empty>
      ) : (
        <table {...stylex.props(tb.table)} aria-label="Pipelines">
          <thead>
            <tr>
              {(
                [
                  ['Pipeline'],
                  ['Status'],
                  ['Recent runs', tb.hideSm],
                  ['Repository', tb.hideSm],
                ] as const
              ).map(([h, hide]) => (
                <th key={h} scope="col" {...stylex.props(tb.th, hide)}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((pl) => {
              const it = (pl.runs ?? [])[0];
              if (!it) return null;
              const st = statusOf(it);
              return (
                <tr key={it.id} tabIndex={0} aria-selected={it.id === selectedId} onClick={() => onOpen?.(it)} onKeyDown={(e) => e.key === 'Enter' && onOpen?.(it)} {...stylex.props(tb.row, it.id === selectedId && tb.on)}>
                  <td {...stylex.props(tb.td)}>
                    <div {...stylex.props(s.cell, tb.t1)}>
                      <Icon name="k-Pipeline" xstyle={s.icon} />
                      {pl.title}
                    </div>
                    <div {...stylex.props(tb.t2, x.mono)}>{shortId(it.id)}</div>
                  </td>
                  <td {...stylex.props(tb.td)}>
                    <Status tone={st.tone} word={st.word} />
                  </td>
                  <td {...stylex.props(tb.td, tb.hideSm)}>
                    <ul {...stylex.props(s.runs)} aria-label={`${pl.title} recent runs`}>
                      {(pl.runs ?? []).map((r) => {
                        const rs = statusOf(r);
                        return (
                          <li key={r.id} aria-label={`${shortId(r.id)} ${rs.word}`} {...stylex.props(s.run)}>
                            <Status tone={rs.tone} word={rs.word} wordStyle={x.sr} />
                          </li>
                        );
                      })}
                    </ul>
                  </td>
                  <td {...stylex.props(tb.td, tb.hideSm)}>{it.repository ? <Badge icon="k-Repository">{it.repository}</Badge> : <span {...stylex.props(x.muted)}>-</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}

export function FleetView({
  kind,
  fleet,
  error,
  scope = '',
  onOpen,
  selectedId,
  now: nowOverride,
  runs = getPipelineRuns,
  enroll = enrollMachine,
  places = loadPlaces,
  me,
  reload = 0,
}: {
  kind: 'Machine' | 'Runner' | 'Pipeline';
  fleet: FleetHealth | null | undefined;
  error?: string | null;
  scope?: string;
  onOpen?: (it: Item) => void;
  selectedId?: string;
  now?: number;
  runs?: (scope: string) => Promise<PipelineRuns[]>;
  enroll?: typeof enrollMachine;
  places?: () => Promise<Item[]>;
  // me is the caller (GET /api/whoami): a member is not offered Enroll. Unknown offers it; the server decides.
  me?: Whoami | null;
  reload?: number;
}) {
  const title = { Machine: 'Machines', Runner: 'Runners', Pipeline: 'Pipelines' }[kind];
  const metricTimes = kind === 'Machine' ? fleet?.machines?.flatMap((machine) => Object.values(machine.healthObservedAt ?? {})) ?? [] : [];
  const ageTimes = fleet?.machines?.flatMap((machine) => [
    machine.lastSeen,
    ...Object.values(machine.healthObservedAt ?? {}),
    ...(machine.runners ?? []).map((runner) => machine.runnerState?.[runner.id]?.lastSeen),
  ]) ?? [];
  const now = useTimeLabelClock(ageTimes, nowOverride, [], metricTimes);
  if (error)
    return (
      <>
        <ViewHead title={title} />
        <Failed what="the fleet" error={error} />
      </>
    );
  if (!fleet)
    return (
      <>
        <ViewHead title={title} />
        <Skeleton label={`Loading ${title.toLowerCase()}`} />
      </>
    );
  if (kind === 'Machine') return <Machines fleet={fleet} onOpen={onOpen} selectedId={selectedId} now={now} enroll={enroll} places={places} me={me} reload={reload} />;
  if (kind === 'Runner') return <Runners fleet={fleet} onOpen={onOpen} selectedId={selectedId} now={now} />;
  return <Pipelines fleet={fleet} scope={scope} onOpen={onOpen} selectedId={selectedId} runs={runs} reload={reload} />;
}
