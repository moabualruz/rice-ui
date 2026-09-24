import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { Dashboards, column, edgesByRepo, weekOf } from './Dashboards';
import type { FleetHealth, Graph, Series, Stats } from '../lib/api';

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
  errorBudgets: [{ slo: 'api-latency', target: '99.9%', remaining: 0.4 }],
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
const series = (n: number, over: (i: number) => Partial<B> = () => ({})): Series => ({ scope: '', weeks: 12, buckets: Array.from({ length: n }, (_, i) => bucket(i, over(i))), summary: { throughput: 5.5, ciPassRate: 0.9, mttaSeconds: 0, fleetUtilisation: 0 } });
const noEdges = async (): Promise<Graph> => ({ root: '', depth: 0, nodes: [], edges: [] });
const noSeries = async (): Promise<Series> => ({ scope: '', weeks: 12, buckets: [], summary: { throughput: 0, ciPassRate: 0, mttaSeconds: 0, fleetUtilisation: 0 } });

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

test('fleet charts: queue bars, pass and fail, meters and gauges; a machine mark opens its packet', () => {
  const open = vi.fn();
  render(<Dashboards stats={stats} fleet={fleet} onOpen={open} load={noSeries} loadEdges={noEdges} />);
  expect(screen.getByRole('img', { name: 'Queued jobs per machine' })).toHaveTextContent('mkh-pc');
  expect(screen.getByRole('img', { name: 'mkh-pc Mem 90 percent, At limit' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'worst 90 percent, At limit' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'mkh-pc: open its packet' }));
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 'mc:a' }));
  fireEvent.click(screen.getByRole('button', { name: 'mkh-pc health: open its packet' }));
  expect(open).toHaveBeenCalledTimes(2);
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
