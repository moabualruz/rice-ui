import * as stylex from '@stylexjs/stylex';

import { color, space, font, text } from '../tokens/tokens.stylex';
import type { FleetHealth, Item } from '../lib/api';
import { statusOf } from './ItemView';

// The Runners and Machines screens (tracker issue 41), read from the fleet op the shell already loads
// and refetches on every change: each runner with its machine, real status, tier and pool, current job
// and the machine's facts; each machine with its facts, measured speed and live IO. A row opens the
// item's context drawer. Styles reference design tokens only (ADR-0002).
export type MachineHealth = NonNullable<FleetHealth['machines']>[number];
type Facts = NonNullable<MachineHealth['facts']>;
type Disk = NonNullable<Facts['disks']>[number];

const s = stylex.create({
  table: { fontFamily: font.sans, fontSize: text.bodySmSize, borderCollapse: 'collapse', width: '100%', color: color.fg },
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
    verticalAlign: 'top',
  },
  row: { cursor: 'pointer', backgroundColor: { default: 'transparent', ':hover': color.bgSubtle } },
  sub: { display: 'block', color: color.muted, fontFamily: font.mono, fontSize: text.bodySmSize },
  empty: { color: color.muted, paddingBlock: space.s3 },
  ready: { color: color.success },
  progress: { color: color.info },
  review: { color: color.warn },
  blocked: { color: color.danger },
  done: { color: color.muted },
  dl: { display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: space.s2, margin: 0 },
  dt: { color: color.muted },
  dd: { margin: 0 },
});

// gib renders bytes as GiB with one decimal ("" when unknown).
export const gib = (b?: number) => (b ? `${(b / 2 ** 30).toFixed(1)} GiB` : '');

// platform is "linux/amd64 · AMD Ryzen 9 5950X · 32 cores · 46.0 GiB" ("" before any measurement).
export function platform(f?: Facts | null): string {
  if (!f) return '';
  return [`${f.os}/${f.arch}`, f.cpuModel, f.cores ? `${f.cores} cores` : '', gib(f.memoryBytes)].filter(Boolean).join(' · ');
}

// diskLine is "md0 nvme raid0 /workspace/nvme 50% used · 2500/2000 MB/s r/w · 12000/9000 IOPS · p99 200us".
export function diskLine(d: Disk, io?: number): string {
  const parts = [[d.device, d.media, d.raid, (d.mounts ?? []).join(' ')].filter(Boolean).join(' ')];
  if (d.mounts?.length) parts.push(`${Math.round(d.usedPct)}% used, ${gib(d.freeBytes)} free`);
  else parts.push(`spare, ${gib(d.sizeBytes)}`);
  const b = d.bench;
  if (b?.skipped) parts.push(`bench skipped: ${b.skipped}`);
  else if (b) {
    parts.push(`${b.seqReadMBps}/${b.seqWriteMBps} MB/s r/w`, `${b.randReadIOPS}/${b.randWriteIOPS} IOPS`, `p99 ${b.readP99Us}/${b.writeP99Us}us`);
    if (!b.direct) parts.push('cached');
  }
  if (io !== undefined) parts.push(`live IO ${Math.round(io * 100)}%`);
  return parts.join(' · ');
}

function StatusWord({ it }: { it: Item }) {
  const st = statusOf(it);
  return (
    <span {...stylex.props(s[st.tone])}>
      {st.mark} {st.word}
    </span>
  );
}

// RunnersTable lists every runner the fleet reports, with its machine and managed state.
export function RunnersTable({ fleet, onSelect }: { fleet?: FleetHealth | null; onSelect: (it: Item) => void }) {
  const rows = (fleet?.machines ?? []).flatMap((m) => (m.runners ?? []).map((r) => ({ r, m, st: m.runnerState?.[r.id] })));
  if (!rows.length) return <p {...stylex.props(s.empty)}>No runners reported.</p>;
  return (
    <table {...stylex.props(s.table)} aria-label="Runners">
      <thead>
        <tr>
          {['Runner', 'Status', 'Machine', 'Tier / pool', 'Current job', 'Last seen'].map((h) => (
            <th key={h} {...stylex.props(s.th)}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ r, m, st }) => (
          <tr key={r.id} {...stylex.props(s.row)} onClick={() => onSelect(r)}>
            <td {...stylex.props(s.cell)}>
              {r.title}
              {st?.unit && <span {...stylex.props(s.sub)}>{st.unit}</span>}
            </td>
            <td {...stylex.props(s.cell)}>
              <StatusWord it={r} />
            </td>
            <td {...stylex.props(s.cell)}>
              {m.machine.title}
              <span {...stylex.props(s.sub)}>{platform(m.facts)}</span>
            </td>
            <td {...stylex.props(s.cell)}>
              {[st?.tier, st?.pool].filter(Boolean).join(' / ')}
              {st?.disk && <span {...stylex.props(s.sub)}>{gib(st.disk.freeBytes)} free</span>}
            </td>
            <td {...stylex.props(s.cell)}>
              {st?.job ? (
                <>
                  {st.job.repo}
                  <span {...stylex.props(s.sub)}>{[st.job.name, st.job.runId && `run ${st.job.runId}`].filter(Boolean).join(' · ')}</span>
                </>
              ) : (
                ''
              )}
            </td>
            <td {...stylex.props(s.cell)}>{st?.lastSeen ?? ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// MachinesTable lists every machine with its facts, measured speed and live IO.
export function MachinesTable({ fleet, onSelect }: { fleet?: FleetHealth | null; onSelect: (it: Item) => void }) {
  const ms = fleet?.machines ?? [];
  if (!ms.length) return <p {...stylex.props(s.empty)}>No machines enrolled.</p>;
  return (
    <table {...stylex.props(s.table)} aria-label="Machines">
      <thead>
        <tr>
          {['Machine', 'Status', 'Platform', 'Speed', 'Live IO', 'Runners'].map((h) => (
            <th key={h} {...stylex.props(s.th)}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {ms.map((m) => (
          <tr key={m.machine.id} {...stylex.props(s.row)} onClick={() => onSelect(m.machine)}>
            <td {...stylex.props(s.cell)}>
              {m.machine.title}
              <span {...stylex.props(s.sub)}>{m.lastSeen ? `seen ${m.lastSeen}` : 'no heartbeat yet'}</span>
            </td>
            <td {...stylex.props(s.cell)}>
              <StatusWord it={m.machine} />
            </td>
            <td {...stylex.props(s.cell)}>{platform(m.facts) || 'not measured yet'}</td>
            <td {...stylex.props(s.cell)}>
              {m.facts ? `CPU ${m.facts.cpuMulti} (1 thread ${m.facts.cpuSingle})` : ''}
              {(m.facts?.disks ?? []).map((d) => (
                <span key={d.device} {...stylex.props(s.sub)}>
                  {diskLine(d, m.health?.[`io:${d.device}`])}
                </span>
              ))}
            </td>
            <td {...stylex.props(s.cell)}>{liveIO(m)}</td>
            <td {...stylex.props(s.cell)}>{(m.runners ?? []).length}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// liveIO is the busiest disk's utilisation and the PSI io pressure, as far as either is known.
export function liveIO(m: MachineHealth): string {
  const parts = [];
  const io = m.health?.io;
  if (io !== undefined) parts.push(`busiest disk ${Math.round(io * 100)}%`);
  if (m.ioPressure !== undefined && m.ioPressure !== null) parts.push(`pressure ${m.ioPressure}%`);
  return parts.join(' · ');
}

// MachineFacts is the drawer's facts section for one machine: platform, each disk with its benchmark
// and live IO, and the measurement time.
export function MachineFacts({ m }: { m: MachineHealth }) {
  const f = m.facts;
  if (!f) return <p {...stylex.props(s.empty)}>No facts measured yet (the agent measures at install, then daily).</p>;
  return (
    <section aria-label="Machine facts">
      <dl {...stylex.props(s.dl)}>
        <dt {...stylex.props(s.dt)}>Platform</dt>
        <dd {...stylex.props(s.dd)}>{platform(f)}</dd>
        <dt {...stylex.props(s.dt)}>CPU score</dt>
        <dd {...stylex.props(s.dd)}>
          {f.cpuMulti} all cores, {f.cpuSingle} one thread
        </dd>
        {(f.disks ?? []).map((d) => (
          <FactRow key={d.device} label={d.device} value={diskLine(d, m.health?.[`io:${d.device}`])} />
        ))}
        {liveIO(m) && <FactRow label="Live IO" value={liveIO(m)} />}
        <dt {...stylex.props(s.dt)}>Measured</dt>
        <dd {...stylex.props(s.dd)}>{f.measuredAt}</dd>
      </dl>
    </section>
  );
}

function FactRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt {...stylex.props(s.dt)}>{label}</dt>
      <dd {...stylex.props(s.dd)}>{value}</dd>
    </>
  );
}
