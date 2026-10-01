import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { Dashboards, column, edgesByRepo, weekOf } from './Dashboards';
import { FleetView } from './FleetView';
import type { FleetHealth, Graph, Series, Stats } from '../lib/api';
import { publishLiveMessage } from '../lib/live';

afterEach(() => localStorage.clear());

const stats: Stats = {
  scope: '',
  total: 40,
  frontierSize: 7,
  blocked: 3,
  openWork: [{ label: 'PullRequest', n: 4 }],
  byScope: [],
  byKind: [],
  byStatus: [],
  errorBudgets: [{ slo: 'api-latency', target: '99.9%', remaining: 0.4, sampleTimeStatus: 'missing' }],
  mttaSeconds: 300,
  mttrSeconds: 7200,
  openIncidents: 1,
  onCall: 'mkh',
};
const item = (id: string, title: string, status = 'up', kind = 'Machine') => ({ id, kind, title, status, blockedBy: 0, unblocks: 0 });
const fleet: FleetHealth = {
  machines: [
    {
      machine: item('mc:a', 'mkh-pc'),
      runners: [item('r1', 'r1', 'busy', 'Runner'), item('r2', 'r2', 'offline', 'Runner')],
      capabilities: ['ci-runner'],
      health: { cpu: 0.62, mem: 0.9, io: 0.3 },
      healthObservedAt: { cpu: '2026-09-23T11:59:00Z', mem: '2026-09-23T11:56:00Z', io: '2026-09-23T11:58:00Z' },
      healthy: true,
      queued: { r1: 3 },
      runnerState: {},
    },
    { machine: item('mc:b', 'hetzner', 'down'), runners: [], capabilities: [], health: {}, healthy: false, queued: {}, runnerState: {} },
  ],
  queueDepth: 3,
  unhealthy: ['mc:b'],
  pipelines: { running: 1, passed: 9, failed: 1 },
};
// A weekly history: one bucket per value, newest last.
type B = NonNullable<Series['buckets']>[number];
const bucket = (i: number, over: Partial<B> = {}): B => ({ start: new Date(Date.UTC(2026, 6, 6 + i * 7)).toISOString(), opened: 3, closed: 4 + i, merged: 2 + i, pipelinesPassed: 5, pipelinesFailed: i % 2, incidents: 0, ...over });
const series = (n: number, over: (i: number) => Partial<B> = () => ({})): Series => ({ scope: '', weeks: 12, buckets: Array.from({ length: n }, (_, i) => bucket(i, over(i))), summary: { throughput: 5.5, ciPassRate: 0.9, mttaSeconds: 0, fleetUtilisation: 0 }, latestSnapshotAt: null });
const noEdges = async (): Promise<Graph> => ({ root: '', depth: 0, nodes: [], edges: [] });
const noSeries = async (): Promise<Series> => ({ scope: '', weeks: 12, buckets: [], summary: { throughput: 0, ciPassRate: 0, mttaSeconds: 0, fleetUtilisation: 0 }, latestSnapshotAt: null });

test('the stat strip shows the five tiles and each drills into its list', () => {
  const drill = vi.fn();
  render(<Dashboards stats={stats} fleet={fleet} onDrill={drill} load={noSeries} loadEdges={noEdges} />);
  const strip = screen.getByRole('region', { name: 'Headline numbers' });
  const tile = (name: RegExp) => within(strip).getByRole('button', { name });
  expect(tile(/^Ready/)).toHaveTextContent('Ready7');
  expect(tile(/^Blocked/)).toHaveTextContent('Blocked3');
  expect(tile(/^Runners online/)).toHaveTextContent('1 / 2');
  expect(tile(/^Runners online/)).toHaveTextContent('1 offline');
  expect(tile(/^Pipeline pass/)).toHaveTextContent('90%');
  expect(tile(/^Open PullRequests/)).toHaveTextContent('4');
  fireEvent.click(tile(/^Blocked/));
  expect(drill).toHaveBeenLastCalledWith('Issue', 'Blocked');
  fireEvent.click(tile(/^Ready/));
  expect(drill).toHaveBeenLastCalledWith('frontier');
  fireEvent.click(tile(/^Runners online/));
  expect(drill).toHaveBeenLastCalledWith('Runner');
});

test('before the fleet arrives and before any finished run the fleet tiles say so', () => {
  render(<Dashboards stats={stats} load={noSeries} loadEdges={noEdges} />);
  const strip = screen.getByRole('region', { name: 'Headline numbers' });
  expect(within(strip).getByRole('button', { name: /^Runners online/ })).toHaveTextContent('loading fleet');
  expect(within(strip).getByRole('button', { name: /^Pipeline pass/ })).toHaveTextContent('no runs');
});

test('dashboard shows the age of the latest global snapshot', async () => {
  const now = Date.parse('2026-09-26T12:00:00Z');
  const at = '2026-09-26T11:00:00Z';
  const load = async () => ({ ...series(6), latestSnapshotAt: at });
  render(<Dashboards stats={stats} now={now} load={load} loadEdges={noEdges} />);

  const sample = await screen.findByText('Latest global sample · 1h ago');
  expect(sample).toHaveAttribute('title', 'Latest global snapshot at 2026-09-26T11:00:00.000Z');
});

test('dashboard marks a global snapshot stale after two hours', async () => {
  const now = Date.parse('2026-09-26T12:00:00Z');
  const at = new Date(now - 2 * 60 * 60 * 1000 - 1).toISOString();
  const load = async () => ({ ...series(6), latestSnapshotAt: at });
  render(<Dashboards stats={stats} now={now} load={load} loadEdges={noEdges} />);

  const sample = await screen.findByText('Global snapshot stale · 2h ago');
  expect(sample).toHaveAttribute('title', `Latest global snapshot at ${new Date(at).toISOString()}`);
});

test('dashboard sample turns stale when its age crosses two hours while mounted', async () => {
  const at = '2026-09-26T08:00:00Z';
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(at) + 2 * 60 * 60 * 1000 - 1);
  try {
    const load = async () => ({ ...series(6), latestSnapshotAt: at });
    render(<Dashboards stats={stats} load={load} loadEdges={noEdges} />);
    await act(async () => {});
    expect(screen.getByText('Latest global sample · 2h ago')).toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(2); });
    expect(screen.getByText('Global snapshot stale · 2h ago')).toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

test('dashboard explains when the global snapshot time is null', async () => {
  render(<Dashboards stats={stats} now={Date.parse('2026-09-26T12:00:00Z')} load={async () => series(6)} loadEdges={noEdges} />);

  expect(await screen.findByText('No global snapshot sample available.')).toBeInTheDocument();
});

test('scoped dashboard does not label snapshot history as global', async () => {
  const scope = 'ws:curaos';
  const load = async () => ({ ...series(6), scope, latestSnapshotAt: null });
  render(<Dashboards stats={stats} scope={scope} now={Date.parse('2026-09-26T12:00:00Z')} load={load} loadEdges={noEdges} />);

  expect(await screen.findByText('Snapshot history unavailable for this scope.')).toBeInTheDocument();
  expect(screen.queryByText(/global snapshot|global sample/i)).not.toBeInTheDocument();
});

test('fleet charts: queue bars, pass and fail, meters and gauges; a machine mark opens its packet', () => {
  const open = vi.fn();
  render(<Dashboards stats={stats} fleet={fleet} onOpen={open} now={Date.parse('2026-09-23T12:00:00Z')} load={noSeries} loadEdges={noEdges} />);
  expect(screen.getByRole('img', { name: 'Queued jobs per machine' })).toHaveTextContent('mkh-pc');
  expect(screen.getByRole('img', { name: 'mkh-pc Mem 90 percent, At limit' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'worst 90 percent, At limit' })).toBeInTheDocument();
  expect(screen.getAllByText('Metrics stale · Mem 4m ago')).toHaveLength(2);
  expect(screen.getAllByText('Metrics stale · Mem 4m ago')[0]).toHaveAttribute('title', 'Oldest metric sample: Mem at 2026-09-23T11:56:00.000Z');
  fireEvent.click(screen.getByRole('button', { name: 'mkh-pc: Metrics stale · Mem 4m ago; open its packet' }));
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 'mc:a' }));
  fireEvent.click(screen.getByRole('button', { name: 'mkh-pc health, Metrics stale · Mem 4m ago: open its packet' }));
  expect(open).toHaveBeenCalledTimes(2);
});

test('machine metric freshness labels turn stale while the mounted views are idle', async () => {
  const observedAt = '2026-09-23T11:58:01.000Z';
  const freshFleet: FleetHealth = {
    ...fleet,
    machines: (fleet.machines ?? []).map((machine, i) => i === 0 ? {
      ...machine,
      healthObservedAt: { cpu: observedAt, mem: observedAt, io: observedAt },
    } : machine),
  };
  const start = Date.parse(observedAt) + 119_000;
  vi.useFakeTimers();
  vi.setSystemTime(start);
  try {
    render(
      <>
        <Dashboards stats={stats} fleet={freshFleet} load={noSeries} loadEdges={noEdges} />
        <FleetView kind="Machine" fleet={freshFleet} places={async () => []} />
      </>,
    );
    await act(async () => {});
    expect(screen.getAllByText(/Metrics current · CPU/)).toHaveLength(2);
    act(() => { vi.advanceTimersByTime(1_002); });

    expect(screen.getAllByText(/Metrics stale · CPU/)).toHaveLength(2);
    expect(screen.getAllByText(/Stale · 2m ago/)).toHaveLength(3);
  } finally {
    vi.useRealTimers();
  }
});

test('with no machines or runs the fleet charts explain what is missing', () => {
  render(<Dashboards stats={stats} fleet={{ machines: [], queueDepth: 0, unhealthy: [], pipelines: { running: 0, passed: 0, failed: 0 } }} load={noSeries} loadEdges={noEdges} />);
  expect(screen.getByRole('figure', { name: 'Runner queue depth per Machine' })).toHaveTextContent('No machines are enrolled');
  expect(screen.getByRole('figure', { name: 'Machine CPU, memory, disk' })).toHaveTextContent('Not available yet');
  expect(screen.getByRole('figure', { name: 'Machine health' })).toHaveTextContent('No machine reports health yet');
});

test('incidents and SLOs: counts, response times, on-call and the budget left, each drilling in', () => {
  const drill = vi.fn();
  render(<Dashboards stats={stats} fleet={fleet} onDrill={drill} load={noSeries} loadEdges={noEdges} />);
  const panel = screen.getByRole('region', { name: 'Incidents and SLOs' });
  expect(panel).toHaveTextContent('Open incidents1');
  expect(panel).toHaveTextContent('MTTA5m');
  expect(panel).toHaveTextContent('MTTR2.0h');
  expect(panel).toHaveTextContent('On callmkh');
  expect(within(panel).getByRole('img', { name: 'api-latency error budget 40 percent left' })).toBeInTheDocument();
  fireEvent.click(within(panel).getByRole('button', { name: /^Open incidents/ }));
  expect(drill).toHaveBeenCalledWith('incidents');
});

test('SLO sample age remains visible without inferring staleness from unknown cadence', async () => {
  const observedAt = '2026-09-26T10:00:00.000Z';
  const withSample: Stats = {
    ...stats,
    errorBudgets: [{ ...stats.errorBudgets[0], observedAt, sampleTimeStatus: 'valid' }],
  };
  render(<Dashboards stats={withSample} now={Date.parse('2026-09-26T10:03:00Z')} load={noSeries} loadEdges={noEdges} />);

  const sample = screen.getByText('SLO sample · 3m ago');
  expect(sample).toHaveAttribute('title', 'Error budget sample observed at 2026-09-26T10:00:00.000Z');
  expect(screen.queryByText(/SLO sample stale/)).not.toBeInTheDocument();
});

test('SLO rows explain missing and malformed sample times', () => {
  const withSampleStates: Stats = {
    ...stats,
    errorBudgets: [
      { ...stats.errorBudgets[0], slo: 'missing', sampleTimeStatus: 'missing' },
      { ...stats.errorBudgets[0], slo: 'invalid', observedAt: undefined, sampleTimeStatus: 'invalid' },
    ],
  };
  render(<Dashboards stats={withSampleStates} now={Date.parse('2026-09-26T12:00:00Z')} load={noSeries} loadEdges={noEdges} />);

  expect(screen.getByText('Sample time unavailable')).toBeInTheDocument();
  expect(screen.getByText('Invalid sample time')).toBeInTheDocument();
});

test('with no SLOs the budget says how to add one; a stats error and loading read as such', () => {
  const { rerender } = render(<Dashboards stats={{ ...stats, errorBudgets: [], onCall: '', mttaSeconds: 0 }} load={noSeries} loadEdges={noEdges} />);
  expect(screen.getByRole('region', { name: 'Incidents and SLOs' })).toHaveTextContent('No SLOs are configured');
  expect(screen.getByRole('region', { name: 'Incidents and SLOs' })).toHaveTextContent('On callnobody');
  rerender(<Dashboards stats={null} error="Error: stats request failed: 500" load={noSeries} loadEdges={noEdges} />);
  expect(screen.getAllByRole('alert')[0]).toHaveTextContent('stats request failed: 500');
  rerender(<Dashboards stats={null} load={noSeries} loadEdges={noEdges} />);
  expect(screen.getByRole('status', { name: 'Loading dashboards' })).toBeInTheDocument();
});

test('with history the tiles get deltas and sparklines and the history charts draw, per scope and range', async () => {
  const load = vi.fn(async () => series(6, (i) => ({ frontierSize: 5 + i, blocked: 4 - (i % 3), ciPassRate: 0.8 + i * 0.02 })));
  render(<Dashboards stats={stats} fleet={fleet} load={load} loadEdges={noEdges} scope="ws:curaos" />);
  await screen.findByRole('img', { name: 'Items closed and PullRequests merged per week' });
  expect(load).toHaveBeenCalledWith('ws:curaos', 12);
  expect(screen.getByRole('img', { name: 'Items opened and blocked per week' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Ready frontier size per week' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Pipeline passes and failures' })).toHaveTextContent('week of');
  expect(screen.getByRole('button', { name: /^Ready/ })).toHaveTextContent('+1 vs last wk');
  expect(screen.getByRole('button', { name: /^Pipeline pass/ })).toHaveTextContent('90%');
  expect(screen.getByRole('button', { name: /^Open PullRequests/ })).toHaveTextContent('7 merged last wk');
  expect(screen.getByRole('figure', { name: 'Throughput' })).toHaveTextContent('5.5 on average');
  fireEvent.click(screen.getByRole('button', { name: '4w' }));
  await waitFor(() => expect(load).toHaveBeenCalledWith('ws:curaos', 4));
  expect(localStorage.getItem('rice.weeks')).toBe('4');
});

test('snapshot history missing on a scope, too little history, and a failing request each read as such', async () => {
  let fail = true;
  const load = vi.fn(async () => {
    if (fail) throw new Error('series request failed: 500');
    return series(3);
  });
  render(<Dashboards stats={stats} fleet={fleet} load={load} loadEdges={noEdges} scope="ws:curaos" scopeTitle="curaos" />);
  const chart = screen.getByRole('figure', { name: 'Ready frontier size' });
  await waitFor(() => expect(within(chart).getByRole('alert')).toHaveTextContent('series request failed: 500'));
  fail = false;
  fireEvent.click(within(chart).getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(chart).toHaveTextContent('recorded for All workspaces only, not per scope (curaos)'));
  expect(screen.getByRole('figure', { name: 'Throughput' })).not.toHaveTextContent('Not available yet');
});

test('an unscoped range with snapshots too recent, and one with no history at all', async () => {
  const { rerender } = render(<Dashboards stats={stats} fleet={fleet} load={async () => series(3)} loadEdges={noEdges} />);
  const chart = await screen.findByRole('figure', { name: 'Ready frontier size' });
  await waitFor(() => expect(chart).toHaveTextContent('hourly snapshots began too recently'));
  rerender(<Dashboards stats={stats} fleet={fleet} load={noSeries} loadEdges={noEdges} />);
  await waitFor(() => expect(screen.getByRole('figure', { name: 'Throughput' })).toHaveTextContent('Fewer than two weeks of history'));
  expect(screen.getByRole('figure', { name: 'Pipeline pass and fail' })).toHaveTextContent('No pipeline run finished in this range');
});

test('reload refetches history and edges while preserving the selected range', async () => {
  const load = vi.fn(async () => series(6));
  const loadEdges = vi.fn(noEdges);
  const props = { stats, fleet, load, loadEdges, scope: 'ws:curaos' };
  const { rerender } = render(<Dashboards {...props} reload={0} />);
  await screen.findByRole('img', { name: 'Items closed and PullRequests merged per week' });
  fireEvent.click(screen.getByRole('button', { name: '4w' }));
  await waitFor(() => expect(load).toHaveBeenLastCalledWith('ws:curaos', 4));

  const historyCalls = load.mock.calls.length;
  const edgeCalls = loadEdges.mock.calls.length;
  rerender(<Dashboards {...props} reload={1} />);

  await waitFor(() => expect(load).toHaveBeenCalledTimes(historyCalls + 1));
  await waitFor(() => expect(loadEdges).toHaveBeenCalledTimes(edgeCalls + 1));
  expect(load).toHaveBeenLastCalledWith('ws:curaos', 4);
  expect(screen.getByRole('button', { name: '4w' })).toHaveAttribute('aria-pressed', 'true');
});

test('an authorized snapshot patches the active unscoped chart without a series GET', async () => {
  const load = vi.fn(async () => ({
    ...series(2, (i) => ({ frontierSize: i ? 12 : 8, blocked: i ? 3 : 4, openPullRequests: 2, runnersOnline: 1 })),
    buckets: [bucket(0, { start: '2026-09-12T12:00:00Z', frontierSize: 8, blocked: 4, openPullRequests: 2, runnersOnline: 1 }), bucket(1, { start: '2026-09-19T12:00:00Z', frontierSize: 12, blocked: 3, openPullRequests: 2, runnersOnline: 1 })],
    latestSnapshotAt: '2026-09-26T11:00:00Z',
  }));
  const loadEdges = vi.fn(noEdges);
  render(<Dashboards stats={stats} fleet={fleet} now={Date.parse('2026-09-26T12:02:00Z')} load={load} loadEdges={loadEdges} />);
  await screen.findByRole('img', { name: 'Items closed and PullRequests merged per week' });

  const seriesCalls = load.mock.calls.length;
  const edgeCalls = loadEdges.mock.calls.length;
  const sample = { at: '2026-09-26T12:01:00Z', frontierSize: 14, blocked: 1, openPullRequests: 7, runnersOnline: 4, fleetUtilisation: 0.5 };
  act(() => publishLiveMessage({ schemaVersion: 1, cursor: 42, id: 42, ts: sample.at, kind: 'stats_snapshot', summary: 'stats snapshot updated', statsSnapshot: sample }));

  expect(await screen.findByText('Latest global sample · 1m ago')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Ready frontier size per week' })).toHaveTextContent('19 Sept: ready 14');
  expect(load).toHaveBeenCalledTimes(seriesCalls);
  expect(loadEdges).toHaveBeenCalledTimes(edgeCalls);

  act(() => publishLiveMessage({ schemaVersion: 1, cursor: 41, id: 41, ts: '2026-09-26T12:00:00Z', kind: 'stats_snapshot', summary: 'older replay', statsSnapshot: { ...sample, at: '2026-09-26T12:00:00Z', frontierSize: 5 } }));
  act(() => publishLiveMessage({ schemaVersion: 1, cursor: 42, id: 42, ts: sample.at, kind: 'stats_snapshot', summary: 'duplicate replay', statsSnapshot: sample }));
  expect(screen.getByRole('img', { name: 'Ready frontier size per week' })).toHaveTextContent('19 Sept: ready 14');

  act(() => publishLiveMessage({ schemaVersion: 1, cursor: 43, id: 43, ts: sample.at, kind: 'stats_snapshot', summary: 'same-second snapshot', statsSnapshot: { ...sample, frontierSize: 15 } }));
  expect(screen.getByRole('img', { name: 'Ready frontier size per week' })).toHaveTextContent('19 Sept: ready 15');
  expect(load).toHaveBeenCalledTimes(seriesCalls);
});

test.each([{ kind: 'reset', cursor: 0 }, { kind: 'reset', cursor: 2 }, { kind: 'bootstrap', cursor: 0 }])('dashboard discards pre-restore pushes on $kind $cursor and accepts lower chart cursors', async ({ kind, cursor }) => {
  const history = (frontierSize: number, at: string): Series => ({
    ...series(2),
    buckets: [bucket(0, { start: '2026-09-12T12:00:00Z', frontierSize: 8 }), bucket(1, { start: '2026-09-19T12:00:00Z', frontierSize })],
    latestSnapshotAt: at,
  });
  const load = vi.fn().mockResolvedValueOnce(history(12, '2026-09-26T11:00:00Z')).mockResolvedValue(history(5, '2026-09-26T10:00:00Z'));
  const props = { stats, now: Date.parse('2026-09-26T12:02:00Z'), load, loadEdges: noEdges };
  const { rerender } = render(<Dashboards {...props} reload={0} />);
  await screen.findByRole('img', { name: 'Items closed and PullRequests merged per week' });
  const sample = { at: '2026-09-26T12:01:00Z', frontierSize: 14, blocked: 1, openPullRequests: 7, runnersOnline: 4, fleetUtilisation: 0.5 };
  act(() => publishLiveMessage({ schemaVersion: 1, cursor: 42, id: 42, ts: sample.at, kind: 'stats_snapshot', summary: 'before restore', statsSnapshot: sample }));
  expect(screen.getByRole('img', { name: 'Ready frontier size per week' })).toHaveTextContent('19 Sept: ready 14');

  act(() => publishLiveMessage({ schemaVersion: 1, cursor, id: cursor, ts: '', kind, summary: '' }));
  rerender(<Dashboards {...props} reload={1} />); // App already owns reset/bootstrap snapshot reconciliation
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.getByRole('img', { name: 'Ready frontier size per week' })).toHaveTextContent('19 Sept: ready 5'));
  expect(screen.queryByText('Latest global sample · 1m ago')).not.toBeInTheDocument();

  act(() => publishLiveMessage({ schemaVersion: 1, cursor: cursor + 1, id: cursor + 1, ts: '2026-09-26T10:01:00Z', kind: 'stats_snapshot', summary: 'after restore', statsSnapshot: { ...sample, at: '2026-09-26T10:01:00Z', frontierSize: 9 } }));
  expect(screen.getByRole('img', { name: 'Ready frontier size per week' })).toHaveTextContent('19 Sept: ready 9');
  expect(load).toHaveBeenCalledTimes(2);
});

test('newer snapshot cursor wins when the sample timestamp moves backwards', async () => {
  const load = vi.fn(async () => ({
    ...series(2),
    buckets: [bucket(0, { start: '2026-09-12T12:00:00Z', frontierSize: 8 }), bucket(1, { start: '2026-09-19T12:00:00Z', frontierSize: 12 })],
    latestSnapshotAt: null,
  }));
  render(<Dashboards stats={stats} now={Date.parse('2026-09-26T12:02:00Z')} load={load} loadEdges={noEdges} />);
  await screen.findByRole('img', { name: 'Items closed and PullRequests merged per week' });

  act(() => {
    publishLiveMessage({ schemaVersion: 1, cursor: 42, id: 42, ts: '2026-09-26T12:01:00Z', kind: 'stats_snapshot', summary: 'first snapshot', statsSnapshot: { at: '2026-09-26T12:01:00Z', frontierSize: 14, blocked: 1, openPullRequests: 7, runnersOnline: 4, fleetUtilisation: 0.5 } });
    publishLiveMessage({ schemaVersion: 1, cursor: 43, id: 43, ts: '2026-09-26T12:00:00Z', kind: 'stats_snapshot', summary: 'clock moved backwards', statsSnapshot: { at: '2026-09-26T12:00:00Z', frontierSize: 15, blocked: 1, openPullRequests: 7, runnersOnline: 4, fleetUtilisation: 0.5 } });
  });

  expect(screen.getByRole('img', { name: 'Ready frontier size per week' })).toHaveTextContent('19 Sept: ready 15');
});

test.each([
  { name: 'event ahead of fetched history', baseline: 8, event: 15, refreshed: 15 },
  { name: 'event behind fetched history', baseline: 15, event: 8, refreshed: 15 },
])('same-second snapshot refetches when the $name cursor is unknown', async ({ name, baseline, event, refreshed }) => {
  const at = '2026-09-26T12:01:00Z';
  const history = (frontierSize: number): Series => ({
    ...series(2),
    buckets: [bucket(0, { start: '2026-09-12T12:00:00Z', frontierSize }), bucket(1, { start: '2026-09-19T12:00:00Z', frontierSize })],
    latestSnapshotAt: at,
  });
  const load = vi.fn().mockResolvedValueOnce(history(baseline)).mockResolvedValue(history(refreshed));
  render(<Dashboards stats={stats} now={Date.parse('2026-09-26T12:02:00Z')} load={load} loadEdges={noEdges} />);
  await screen.findByRole('img', { name: 'Items closed and PullRequests merged per week' });

  const seriesCalls = load.mock.calls.length;
  act(() => publishLiveMessage({
    schemaVersion: 1,
    cursor: name === 'event ahead of fetched history' ? 42 : 41,
    id: name === 'event ahead of fetched history' ? 42 : 41,
    ts: at,
    kind: 'stats_snapshot',
    summary: 'same-second snapshot',
    statsSnapshot: { at, frontierSize: event, blocked: 1, openPullRequests: 7, runnersOnline: 4, fleetUtilisation: 0.5 },
  }));

  await waitFor(() => expect(load).toHaveBeenCalledTimes(seriesCalls + 1));
  expect(screen.getByRole('img', { name: 'Ready frontier size per week' })).toHaveTextContent(`19 Sept: ready ${refreshed}`);
});

test('same-second snapshot arriving during the first series load triggers one reconciliation', async () => {
  const at = '2026-09-26T12:01:00Z';
  const history = (frontierSize: number): Series => ({
    ...series(2),
    buckets: [bucket(0, { start: '2026-09-12T12:00:00Z', frontierSize }), bucket(1, { start: '2026-09-19T12:00:00Z', frontierSize })],
    latestSnapshotAt: at,
  });
  let resolveFirst!: (value: Series) => void;
  const first = new Promise<Series>((resolve) => { resolveFirst = resolve; });
  const load = vi.fn().mockReturnValueOnce(first).mockResolvedValue(history(15));
  render(<Dashboards stats={stats} now={Date.parse('2026-09-26T12:02:00Z')} load={load} loadEdges={noEdges} />);
  expect(load).toHaveBeenCalledTimes(1);

  act(() => publishLiveMessage({
    schemaVersion: 1,
    cursor: 42,
    id: 42,
    ts: at,
    kind: 'stats_snapshot',
    summary: 'same-second snapshot',
    statsSnapshot: { at, frontierSize: 14, blocked: 1, openPullRequests: 7, runnersOnline: 4, fleetUtilisation: 0.5 },
  }));

  await act(async () => { resolveFirst(history(8)); await first; });
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(screen.getByRole('img', { name: 'Ready frontier size per week' })).toHaveTextContent('19 Sept: ready 15');
});

test('same-second snapshot reconciliation stays with the range that queued it', async () => {
  const at = '2026-09-26T12:01:00Z';
  const history = (weeks: number, frontierSize: number): Series => ({
    ...series(2),
    weeks,
    buckets: [bucket(0, { start: '2026-09-12T12:00:00Z', frontierSize }), bucket(1, { start: '2026-09-19T12:00:00Z', frontierSize })],
    latestSnapshotAt: at,
  });
  let resolveFirst!: (value: Series) => void;
  const first = new Promise<Series>((resolve) => { resolveFirst = resolve; });
  const load = vi.fn().mockReturnValueOnce(first).mockResolvedValueOnce(history(4, 8)).mockResolvedValue(history(12, 11));
  render(<Dashboards stats={stats} now={Date.parse('2026-09-26T12:02:00Z')} load={load} loadEdges={noEdges} />);
  expect(load).toHaveBeenCalledTimes(1);

  act(() => publishLiveMessage({
    schemaVersion: 1,
    cursor: 42,
    id: 42,
    ts: at,
    kind: 'stats_snapshot',
    summary: 'same-second snapshot',
    statsSnapshot: { at, frontierSize: 14, blocked: 1, openPullRequests: 7, runnersOnline: 4, fleetUtilisation: 0.5 },
  }));
  fireEvent.click(screen.getByRole('button', { name: '4w' }));

  await screen.findByText('Latest global sample · 1m ago');
  expect(load).toHaveBeenCalledTimes(2);
  expect(load).toHaveBeenLastCalledWith('', 4);
  expect(screen.getByRole('img', { name: 'Ready frontier size per week' })).toHaveTextContent('19 Sept: ready 8');

  await act(async () => { resolveFirst(history(12, 7)); await first; });
  expect(load).toHaveBeenCalledTimes(2);

  fireEvent.click(screen.getByRole('button', { name: '12w' }));
  await waitFor(() => expect(load).toHaveBeenLastCalledWith('', 12));
  await waitFor(() => expect(screen.getByRole('img', { name: 'Ready frontier size per week' })).toHaveTextContent('19 Sept: ready 11'));
  await act(async () => { await Promise.resolve(); });
  expect(load).toHaveBeenCalledTimes(3);
});

test('a legacy snapshot event without its sample refreshes the active unscoped series once', async () => {
  const load = vi.fn(async () => series(6));
  render(<Dashboards stats={stats} load={load} loadEdges={noEdges} />);
  await screen.findByRole('img', { name: 'Items closed and PullRequests merged per week' });
  const seriesCalls = load.mock.calls.length;

  act(() => publishLiveMessage({ schemaVersion: 1, cursor: 42, id: 42, ts: '2026-09-26T10:00:00Z', kind: 'stats_snapshot', summary: 'legacy snapshot event' }));

  await waitFor(() => expect(load).toHaveBeenCalledTimes(seriesCalls + 1));
  expect(load).toHaveBeenLastCalledWith('', 12);
});

test('a scoped dashboard ignores a full global stats snapshot in solo mode', async () => {
  const scope = 'ws:curaos';
  const load = vi.fn(async () => ({ ...series(6), scope, latestSnapshotAt: null }));
  const loadEdges = vi.fn(noEdges);
  render(<Dashboards stats={stats} fleet={fleet} scope={scope} load={load} loadEdges={loadEdges} />);
  const chart = await screen.findByRole('img', { name: 'Items closed and PullRequests merged per week' });
  const before = chart.textContent;

  const seriesCalls = load.mock.calls.length;
  const sample = { at: '2026-09-26T10:00:00Z', frontierSize: 14, blocked: 1, openPullRequests: 7, runnersOnline: 4, fleetUtilisation: 0.5 };
  act(() => publishLiveMessage({ schemaVersion: 1, cursor: 43, id: 43, ts: sample.at, kind: 'stats_snapshot', summary: 'stats snapshot updated', statsSnapshot: sample }));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));

  expect(load).toHaveBeenCalledTimes(seriesCalls);
  expect(screen.getByRole('img', { name: 'Items closed and PullRequests merged per week' }).textContent).toBe(before);
  expect(screen.getByText('Snapshot history unavailable for this scope.')).toBeInTheDocument();
});

test('column reads a field across weeks, empty when any week lacks it; weekOf labels the week', () => {
  expect(column([bucket(0, { frontierSize: 2.4 }), bucket(1, { frontierSize: 3.6 })], (b) => b.frontierSize)).toEqual([2, 4]);
  expect(column([bucket(0, { frontierSize: 2 }), bucket(1)], (b) => b.frontierSize)).toEqual([]);
  expect(weekOf(bucket(0))).toBe('6 Jul');
});

const node = (id: string, kind: string, title: string, repository?: string) => ({ id, kind, title, status: 'open', blockedBy: 0, unblocks: 0, repository });
const overview: Graph = {
  root: '',
  depth: 0,
  nodes: [node('repo:cp', 'Repository', 'control-plane'), node('repo:fa', 'Repository', 'forge-adapters'), node('i1', 'Issue', 'a', 'control-plane'), node('i2', 'Issue', 'b', 'control-plane'), node('p1', 'PullRequest', 'c', 'forge-adapters'), node('loose', 'Plan', 'd')],
  edges: [
    { src: 'i1', dst: 'i2', rel: 'blocks' },
    { src: 'i2', dst: 'i1', rel: 'documents' },
    { src: 'p1', dst: 'i1', rel: 'implements' },
    { src: 'repo:fa', dst: 'repo:cp', rel: 'depends-on' },
    { src: 'loose', dst: 'i1', rel: 'blocks' },
    { src: 'i1', dst: 'p1', rel: 'targets' },
  ],
};

test('edgesByRepo stacks each relation per Repository, busiest first, leaving out loose items and other relations', () => {
  expect(edgesByRepo(overview)).toEqual({ repos: ['control-plane', 'forge-adapters'], counts: [[1, 0], [0, 1], [0, 1], [0, 0], [1, 0]] });
  expect(edgesByRepo({ ...overview, edges: [] })).toEqual({ repos: [], counts: [[], [], [], [], []] });
});

test('the edges chart draws the scope overview by relation, and reads empty, loading and failed states', async () => {
  const loadEdges = vi.fn(async () => overview);
  const { unmount } = render(<Dashboards stats={stats} fleet={fleet} load={noSeries} loadEdges={loadEdges} scope="ws:curaos" />);
  expect(await screen.findByRole('img', { name: 'Dependency edges by relation per Repository' })).toHaveTextContent('control-plane');
  expect(loadEdges).toHaveBeenCalledWith('ws:curaos');
  expect(screen.getByRole('group', { name: 'Edges legend' })).toHaveTextContent('blocks (bottom)depends-onimplementsdecidesdocuments');
  unmount();

  const none = render(<Dashboards stats={stats} fleet={fleet} load={noSeries} loadEdges={async () => ({ ...overview, edges: [] })} scopeTitle="curaos" />);
  expect(await screen.findByText(/No dependency edges between items of a Repository in curaos/)).toBeInTheDocument();
  none.unmount();

  let fail = true;
  render(
    <Dashboards
      stats={stats}
      fleet={fleet}
      load={noSeries}
      loadEdges={async () => {
        if (fail) throw new Error('graph request failed: 500');
        return overview;
      }}
    />,
  );
  const chart = screen.getByRole('figure', { name: 'Dependency edges by relation, per Repository' });
  expect(within(chart).getByRole('status', { name: 'Loading edges' })).toBeInTheDocument();
  await waitFor(() => expect(within(chart).getByRole('alert')).toHaveTextContent('graph request failed: 500'));
  fail = false;
  fireEvent.click(within(chart).getByRole('button', { name: 'Try again' }));
  expect(await within(chart).findByRole('img', { name: 'Dependency edges by relation per Repository' })).toBeInTheDocument();
});

test('with runner and pull request history those two tiles get a signed delta and a sparkline too', async () => {
  const load = async () => series(4, (i) => ({ runnersOnline: [3, 3, 4, 3][i], openPullRequests: [2, 3, 3, 5][i] }));
  render(<Dashboards stats={stats} fleet={fleet} load={load} loadEdges={noEdges} />);
  const strip = screen.getByRole('region', { name: 'Headline numbers' });
  const runners = within(strip).getByRole('button', { name: /^Runners online/ });
  await waitFor(() => expect(runners).toHaveTextContent('-1 vs last wk'));
  expect(runners).toHaveTextContent('1 / 2');
  expect(runners.querySelector('svg')).not.toBeNull();
  const prs = within(strip).getByRole('button', { name: /^Open PullRequests/ });
  expect(prs).toHaveTextContent('+2 vs last wk');
  expect(prs.querySelector('svg')).not.toBeNull();
});
