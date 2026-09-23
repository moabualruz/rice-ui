import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { Dashboards, daily } from './Dashboards';
import { MetricsNotConfigured, type FleetHealth, type Stats, type VMMatrix } from '../lib/api';

afterEach(() => localStorage.clear());

const stats: Stats = {
  scope: '',
  total: 40,
  frontierSize: 7,
  blocked: 3,
  openWork: [{ label: 'PullRequest', n: 4 }],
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
// A daily series ending on a value: n points, one per day.
const matrix = (values: number[]): VMMatrix => ({ data: { result: [{ metric: {}, values: values.map((v, i) => [1_780_000_000 + i * 86_400, String(v)] as [number, string]) }] } });
const noMetrics = async (): Promise<VMMatrix> => {
  throw new MetricsNotConfigured();
};

test('the stat strip shows the five tiles and each drills into its list', () => {
  const drill = vi.fn();
  render(<Dashboards stats={stats} fleet={fleet} onDrill={drill} range={noMetrics} />);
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
  render(<Dashboards stats={stats} range={noMetrics} />);
  const strip = screen.getByRole('region', { name: 'Headline numbers' });
  expect(within(strip).getByRole('button', { name: /^Runners online/ })).toHaveTextContent('loading fleet');
  expect(within(strip).getByRole('button', { name: /^Pipeline pass/ })).toHaveTextContent('no runs');
});

test('with no metrics backend the history charts say what is missing and link the fix', async () => {
  render(<Dashboards stats={stats} fleet={fleet} range={noMetrics} />);
  const chart = await screen.findByRole('figure', { name: 'Ready frontier size' });
  await waitFor(() => expect(chart).toHaveTextContent('No metrics backend is configured'));
  expect(within(chart).getByRole('link', { name: /RICE_VM_URL/ })).toHaveAttribute('href', '#/config');
  // Charts the API cannot feed at all say so too.
  expect(screen.getByRole('figure', { name: 'Throughput' })).toHaveTextContent('Not available yet');
  expect(screen.getByRole('figure', { name: 'Dependency edges by relation, per Repository' })).toHaveTextContent('Not available yet');
});

test('with history the frontier and open charts draw, and Ready gets its delta and sparkline', async () => {
  const range = vi.fn(async (q = '') => (q.includes('frontier') ? matrix([5, 5, 6, 6, 7, 6, 6, 7, 9]) : matrix([20, 22, 21, 25, 24, 23, 22, 21, 20])));
  render(<Dashboards stats={stats} fleet={fleet} range={range} />);
  await screen.findByRole('img', { name: 'Ready frontier size per day' });
  expect(screen.getByRole('img', { name: 'Open items per day' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /^Ready/ })).toHaveTextContent('+4 vs last wk');
  // Twelve weeks by default, one sample per day, keeping a day that had any sample.
  expect(range).toHaveBeenCalledWith('last_over_time(rice_observe_frontier_size[1d])', 84 * 86_400, 86_400);
});

test('the range control switches the window, persists, and a scoped view explains the fleet-wide history', async () => {
  const range = vi.fn(async () => matrix([1, 2, 3]));
  const { rerender } = render(<Dashboards stats={stats} fleet={fleet} range={range} />);
  fireEvent.click(screen.getByRole('button', { name: '4w' }));
  await waitFor(() => expect(range).toHaveBeenCalledWith(expect.any(String), 28 * 86_400, 86_400));
  expect(localStorage.getItem('rice.weeks')).toBe('4');
  rerender(<Dashboards stats={stats} fleet={fleet} range={range} scoped scopeTitle="curaos" />);
  expect(screen.getByRole('figure', { name: 'Ready frontier size' })).toHaveTextContent('does not follow the scope (curaos)');
});

test('too few samples, and a failing history request, read as such', async () => {
  let fail = true;
  const range = vi.fn(async () => {
    if (fail) throw new Error('metrics request failed: 502');
    return matrix([4]);
  });
  render(<Dashboards stats={stats} fleet={fleet} range={range} />);
  const chart = screen.getByRole('figure', { name: 'Ready frontier size' });
  await waitFor(() => expect(within(chart).getByRole('alert')).toHaveTextContent('metrics request failed: 502'));
  fail = false;
  fireEvent.click(within(chart).getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(chart).toHaveTextContent('fewer than two daily samples'));
});

test('fleet charts: queue bars, pass and fail, meters and gauges; a machine mark opens its packet', () => {
  const open = vi.fn();
  render(<Dashboards stats={stats} fleet={fleet} onOpen={open} range={noMetrics} />);
  expect(screen.getByRole('img', { name: 'Queued jobs per machine' })).toHaveTextContent('mkh-pc');
  expect(screen.getByRole('img', { name: 'Pipeline passes and failures' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'mkh-pc Mem 90 percent, At limit' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'worst 90 percent, At limit' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'mkh-pc: open its packet' }));
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 'mc:a' }));
  fireEvent.click(screen.getByRole('button', { name: 'mkh-pc health: open its packet' }));
  expect(open).toHaveBeenCalledTimes(2);
});

test('with no machines or runs the fleet charts explain what is missing', () => {
  render(<Dashboards stats={stats} fleet={{ machines: [], queueDepth: 0, unhealthy: [], pipelines: { running: 0, passed: 0, failed: 0 } }} range={noMetrics} />);
  expect(screen.getByRole('figure', { name: 'Runner queue depth per Machine' })).toHaveTextContent('No machines are enrolled');
  expect(screen.getByRole('figure', { name: 'Pipeline pass and fail' })).toHaveTextContent('No pipeline run has finished yet');
  expect(screen.getByRole('figure', { name: 'Machine CPU, memory, disk' })).toHaveTextContent('Not available yet');
  expect(screen.getByRole('figure', { name: 'Machine health' })).toHaveTextContent('No machine reports health yet');
});

test('incidents and SLOs: counts, response times, on-call and the budget left, each drilling in', () => {
  const drill = vi.fn();
  render(<Dashboards stats={stats} fleet={fleet} onDrill={drill} range={noMetrics} />);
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
  const { rerender } = render(<Dashboards stats={{ ...stats, errorBudgets: [], onCall: '', mttaSeconds: 0 }} range={noMetrics} />);
  expect(screen.getByRole('region', { name: 'Incidents and SLOs' })).toHaveTextContent('No SLOs are configured');
  expect(screen.getByRole('region', { name: 'Incidents and SLOs' })).toHaveTextContent('On callnobody');
  rerender(<Dashboards stats={null} error="Error: stats request failed: 500" range={noMetrics} />);
  expect(screen.getAllByRole('alert')[0]).toHaveTextContent('stats request failed: 500');
  rerender(<Dashboards stats={null} range={noMetrics} />);
  expect(screen.getByRole('status', { name: 'Loading dashboards' })).toBeInTheDocument();
});

test('daily maps a range answer to day labels and whole values', () => {
  expect(daily(matrix([1.4, 2.6]))).toEqual({ labels: ['28 May', '29 May'], values: [1, 3] });
  expect(daily({ data: { result: [] } })).toEqual({ labels: [], values: [] });
});
