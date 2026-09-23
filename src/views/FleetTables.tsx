import * as stylex from '@stylexjs/stylex';

import { t } from '../tokens/tokens.stylex';
import type { FleetHealth } from '../lib/api';
import { x } from '../ui/kit';

// Machine facts (tracker issue 41): the helpers that render a machine's measured platform, disks and
// live IO, and the drawer's facts section for a selected machine. The Machines and Runners pages
// themselves are views/FleetView.tsx.
export type MachineHealth = NonNullable<FleetHealth['machines']>[number];
type Facts = NonNullable<MachineHealth['facts']>;
type Disk = NonNullable<Facts['disks']>[number];

const s = stylex.create({
  pk: { marginTop: t.sp8 },
  h3: { marginTop: 0, marginBottom: t.sp4 },
  dl: {
    display: 'grid',
    gridTemplateColumns: 'max-content minmax(0, 1fr)',
    rowGap: t.sp3,
    columnGap: t.sp6,
    margin: 0,
    fontSize: t.fs1,
  },
  dt: { color: t.fg3, fontFamily: t.fontMono },
  dd: { margin: 0, color: t.fg, overflowWrap: 'anywhere' },
  note: { margin: 0, fontSize: t.fs1, color: t.fg2 },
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

// liveIO is the busiest disk's utilisation and the PSI io pressure, as far as either is known.
export function liveIO(m: MachineHealth): string {
  const parts = [];
  const io = m.health?.io;
  if (io !== undefined) parts.push(`busiest disk ${Math.round(io * 100)}%`);
  if (m.ioPressure !== undefined && m.ioPressure !== null) parts.push(`pressure ${m.ioPressure}%`);
  return parts.join(' · ');
}

// MachineFacts is the drawer's facts section for one machine: platform, CPU score, each disk with its
// benchmark and live IO, and the measurement time.
export function MachineFacts({ m }: { m: MachineHealth }) {
  const f = m.facts;
  return (
    <section aria-label="Machine facts" {...stylex.props(s.pk)}>
      <h3 {...stylex.props(x.caps, s.h3)}>Machine facts</h3>
      {!f ? (
        <p {...stylex.props(s.note)}>No facts measured yet (the agent measures at install, then daily).</p>
      ) : (
        <dl {...stylex.props(s.dl)}>
          {(
            [
              ['Platform', platform(f)],
              ['CPU score', `${f.cpuMulti} all cores, ${f.cpuSingle} one thread`],
              ...(f.disks ?? []).map((d): [string, string] => [d.device, diskLine(d, m.health?.[`io:${d.device}`])]),
              ...(liveIO(m) ? ([['Live IO', liveIO(m)]] as [string, string][]) : []),
              ['Measured', f.measuredAt],
            ] as [string, string][]
          ).map(([k, v]) => (
            <div key={k} style={{ display: 'contents' }}>
              <dt {...stylex.props(s.dt)}>{k}</dt>
              <dd {...stylex.props(s.dd)}>{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
