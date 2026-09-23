import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import type { FleetHealth } from '../lib/api';
import { diskLine, gib, liveIO, MachineFacts, platform, type MachineHealth } from './FleetTables';
import { FleetView } from './FleetView';

const item = (id: string, kind: string, status: string) => ({ id, kind, title: id.replace('agent:', ''), status, blockedBy: 0, unblocks: 0 });

const mkh: MachineHealth = {
  machine: item('agent:mkh-pc', 'Machine', 'up'),
  runners: [item('agent:mkh-pc-nvme-1', 'Runner', 'busy'), item('agent:mkh-pc-hdd-1', 'Runner', 'stopped')],
  capabilities: ['ci-runner'],
  health: { io: 0.42, 'io:md0': 0.8 },
  healthy: true,
  queued: {},
  lastSeen: '2026-09-23T12:00:00Z',
  ioPressure: 7.5,
  runnerState: {
    'agent:mkh-pc-nvme-1': {
      unit: 'actions.runner.mkh-pc-nvme-1.service',
      tier: 'big',
      pool: 'nvme',
      labels: ['big'],
      job: { repo: 'moabualruz/rice-observe', runId: '123', name: 'ci' },
      lastSeen: '2026-09-23T12:00:01Z',
      disk: { name: 'nvme', path: '/workspace/nvme', freeBytes: 2 ** 31, sizeBytes: 2 ** 32 },
    },
  },
  facts: {
    os: 'linux',
    arch: 'amd64',
    cpuModel: 'AMD Ryzen 9 5950X 16-Core Processor',
    cores: 32,
    memoryBytes: 46 * 2 ** 30,
    cpuSingle: 1500,
    cpuMulti: 30000,
    measuredAt: '2026-09-23T00:00:00Z',
    disks: [
      {
        device: 'md0',
        media: 'nvme',
        raid: 'raid0',
        mounts: ['/workspace/nvme'],
        sizeBytes: 2 ** 32,
        freeBytes: 2 ** 31,
        usedPct: 50,
        bench: {
          dir: '/workspace/nvme',
          seqReadMBps: 2500,
          seqWriteMBps: 2000,
          randReadIOPS: 12000,
          randWriteIOPS: 9000,
          readP50Us: 80,
          readP99Us: 200,
          writeP50Us: 90,
          writeP99Us: 400,
          bytes: 1,
          direct: true,
        },
      },
      { device: 'sdd', media: 'ssd', sizeBytes: 447 * 2 ** 30, freeBytes: 0, usedPct: 0 },
    ],
  },
};
const laptop: MachineHealth = {
  machine: item('agent:laptop', 'Machine', 'unknown'),
  runners: [item('agent:laptop-1', 'Runner', 'offline')],
  capabilities: [],
  health: {},
  healthy: false,
  queued: {},
  runnerState: {},
};
const fleet = { machines: [mkh, laptop], queueDepth: 0, unhealthy: [], pipelines: { running: 0, passed: 0, failed: 0 } } as FleetHealth;

test('the Runners page shows each runner with its unit, real status, tier and pool, free space and current job', () => {
  const onOpen = vi.fn();
  render(<FleetView kind="Runner" fleet={fleet} onOpen={onOpen} />);
  const rows = within(screen.getByRole('table', { name: 'Runners' })).getAllByRole('row');
  expect(rows).toHaveLength(4);
  expect(rows[1]).toHaveTextContent('mkh-pc-nvme-1');
  expect(rows[1]).toHaveTextContent('Busy');
  expect(rows[1]).toHaveTextContent('actions.runner.mkh-pc-nvme-1.service');
  expect(rows[1]).toHaveTextContent('big / nvme');
  expect(rows[1]).toHaveTextContent('2.0 GiB free');
  expect(rows[1]).toHaveTextContent('moabualruz/rice-observe');
  expect(rows[1]).toHaveTextContent('ci · run 123');
  expect(rows[2]).toHaveTextContent('Stopped');
  expect(rows[3]).toHaveTextContent('Offline');
  fireEvent.click(rows[3]);
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'agent:laptop-1' }));
});

test('the Machines page shows the platform and CPU score, and says when nothing is measured', () => {
  const onOpen = vi.fn();
  render(<FleetView kind="Machine" fleet={fleet} onOpen={onOpen} />);
  const rows = within(screen.getByRole('table', { name: 'Machines' })).getAllByRole('row');
  expect(rows[1]).toHaveTextContent('32 cores · 46.0 GiB');
  expect(rows[1]).toHaveTextContent('linux/amd64 · CPU 30000');
  expect(rows[2]).toHaveTextContent('not measured');
  expect(rows[2]).toHaveTextContent('never');
  expect(rows[2]).toHaveTextContent('Unknown');
  fireEvent.click(rows[1]);
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'agent:mkh-pc' }));
});

test('the drawer facts list the platform, every disk and live IO', () => {
  render(<MachineFacts m={mkh} />);
  const facts = screen.getByRole('region', { name: 'Machine facts' });
  expect(facts).toHaveTextContent('30000 all cores, 1500 one thread');
  expect(facts).toHaveTextContent('live IO 80%');
  expect(facts).toHaveTextContent('busiest disk 42%');
  expect(facts).toHaveTextContent('2026-09-23T00:00:00Z');
  render(<MachineFacts m={laptop} />);
  expect(screen.getByText(/No facts measured yet/)).toBeInTheDocument();
});

test('formatting helpers', () => {
  expect(gib(undefined)).toBe('');
  expect(platform(null)).toBe('');
  expect(liveIO(laptop)).toBe('');
  const skipped = { device: 'sda', media: 'virtual', mounts: ['/'], sizeBytes: 1, freeBytes: 1, usedPct: 91, bench: { skipped: 'over 90% full' } };
  expect(diskLine(skipped as never)).toBe('sda virtual / · 91% used, 0.0 GiB free · bench skipped: over 90% full');
  const cached = { ...mkh.facts!.disks![0], bench: { ...mkh.facts!.disks![0].bench!, direct: false } };
  expect(diskLine(cached)).toContain('cached');
});
