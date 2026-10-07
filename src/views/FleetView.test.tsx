import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { FleetView } from './FleetView';
import type { FleetHealth, Item, Whoami } from '../lib/api';

const NOW = Date.parse('2026-09-23T12:00:00Z');
const item = (id: string, title: string, status: string, kind: string): Item => ({ id, kind, title, status, blockedBy: 0, unblocks: 0 });
const fleet: FleetHealth = {
  machines: [
    {
      machine: item('agent:mkh-pc', 'mkh-pc', 'up', 'Machine'),
      runners: [item('agent:mkh-pc/r1', 'mkh-pc/r1', 'busy', 'Runner'), item('agent:mkh-pc/r2', 'mkh-pc/r2', 'offline', 'Runner')],
      capabilities: ['ci-runner'],
      health: { cpu: 0.62, mem: 0.91, disk: 0.3 },
      healthObservedAt: { cpu: '2026-09-23T11:59:00Z', mem: '2026-09-23T11:56:00Z', disk: '2026-09-23T11:58:00Z' },
      healthy: true,
      queued: { 'agent:mkh-pc/r1': 2 },
      runnerState: {
        'agent:mkh-pc/r1': { job: { name: 'web-ci', repo: 'curaos/web', runId: '7' }, pool: 'nvme', disk: { name: 'nvme', path: '/w', freeBytes: 2e11, sizeBytes: 1e12 }, labels: ['linux', 'x64'], lastSeen: '2026-09-23T11:59:30Z' },
        // The API serves job and disk null for an idle or offline runner (CONTRACT.md RunnerInfo).
        'agent:mkh-pc/r2': { job: null as never, disk: null as never, labels: [], unit: 'r2.service', offlineReason: 'listener down' },
      },
      lastSeen: '2026-09-23T11:58:00Z',
      owners: [item('person/mkh', 'mkh', 'active', 'Person')],
      serves: [item('proj:cp', 'Control plane', 'open', 'Project'), item('ws:curaos', 'curaos', 'open', 'Workspace')],
      agent: { running: '0.4.1', desired: '0.4.2', drift: true },
      facts: { os: 'linux', arch: 'amd64', cores: 16, cpuModel: 'Ryzen', memoryBytes: 64e9, cpuSingle: 0, cpuMulti: 0, disks: null, measuredAt: '' },
    },
    { machine: item('agent:hetzner', 'hetzner', 'down', 'Machine'), runners: [], capabilities: [], health: {}, healthy: false, queued: {}, runnerState: {}, owners: null, serves: null },
  ],
  queueDepth: 2,
  unhealthy: ['agent:hetzner'],
  pipelines: { running: 1, passed: 3, failed: 1 },
};

test('Machines lists each machine with its state, health meters, runners, agent drift, facts and last seen', () => {
  const open = vi.fn();
  render(<FleetView kind="Machine" fleet={fleet} onOpen={open} now={NOW} />);
  expect(screen.getByRole('heading', { level: 1, name: 'Machines' })).toBeInTheDocument();
  const rows = within(screen.getByRole('table', { name: 'Machines' })).getAllByRole('row').slice(1);
  expect(rows[0]).toHaveTextContent('mkh-pc');
  expect(rows[0]).toHaveTextContent('At limit');
  expect(within(rows[0]).getByRole('img', { name: 'mkh-pc Mem 91 percent, At limit' })).toBeInTheDocument();
  expect(rows[0]).toHaveTextContent('1/2');
  expect(rows[0]).toHaveTextContent('2 queued');
  expect(within(rows[0]).getByText('1m ago')).toHaveAttribute('dateTime', '2026-09-23T11:59:00.000Z');
  expect(within(rows[0]).getByText('2m ago', { selector: 'time' })).toHaveAttribute('dateTime', '2026-09-23T11:58:00.000Z');
  expect(within(rows[0]).getByText('Stale · 4m ago')).toHaveAttribute('dateTime', '2026-09-23T11:56:00.000Z');
  expect(within(rows[0]).getByRole('cell', { name: '2m ago' })).toBeInTheDocument(); // heartbeat age remains separate
  expect(rows[0]).toHaveTextContent('wants 0.4.2');
  expect(rows[0]).toHaveTextContent('16 cores · 59.6 GiB');
  expect(rows[0]).toHaveTextContent('2m ago');
  expect(within(rows[0]).getByRole('cell', { name: 'mkh' })).toBeInTheDocument();
  expect(within(rows[0]).getByRole('cell', { name: 'Control plane, curaos' })).toBeInTheDocument();
  expect(within(rows[1]).getByRole('cell', { name: 'no owner' })).toBeInTheDocument();
  expect(within(rows[1]).getByRole('cell', { name: 'nothing yet' })).toBeInTheDocument();
  expect(rows[1]).toHaveTextContent('Down');
  expect(rows[1]).toHaveTextContent('no metrics');
  expect(rows[1]).toHaveTextContent('not measured');
  expect(rows[1]).toHaveTextContent('never');
  fireEvent.click(rows[0]);
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 'agent:mkh-pc' }));
  fireEvent.keyDown(rows[1], { key: 'Enter' });
  expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'agent:hetzner' }));
});

test('Enroll machine shows the one-time token and the install command, and reports a refusal', async () => {
  let refuse = true;
  const enroll = vi.fn(async (machine: string) => {
    if (refuse) throw new Error('enroll failed: 403 not an admin');
    return { machine: `agent:${machine}`, token: 'tok-123', expiresAt: '2026-10-23T00:00:00Z', metricsKey: 'mk-1', person: 'person/mkh', serves: '', install: 'rice-observe agent install --server https://observe.example --machine laptop --token file:/dev/stdin --metrics-key mk-1' };
  });
  const places = vi.fn(async () => [item('proj:cp', 'Control plane', 'open', 'Project'), item('ws:curaos', 'curaos', 'open', 'Workspace')]);
  render(<FleetView kind="Machine" fleet={fleet} now={NOW} enroll={enroll} places={places} />);
  fireEvent.click(screen.getByRole('button', { name: 'Enroll machine' }));
  const panel = screen.getByRole('region', { name: 'Enroll a machine' });
  // The command the machine runs shows before enrolling, filled in as the name is typed.
  expect(within(panel).getByLabelText('Install command')).toHaveTextContent(`rice-observe agent install --server ${location.origin} --machine <name> --token file:/dev/stdin`);
  fireEvent.change(within(panel).getByLabelText('Machine name'), { target: { value: 'laptop' } });
  expect(within(panel).getByLabelText('Install command')).toHaveTextContent('--machine laptop');
  const serves = within(panel).getByRole('combobox', { name: 'Serves' });
  await waitFor(() => expect(within(serves).getAllByRole('option').map((o) => o.textContent)).toEqual(['Nothing yet', 'Project: Control plane', 'Workspace: curaos']));
  fireEvent.change(serves, { target: { value: 'ws:curaos' } });
  fireEvent.click(within(panel).getByRole('button', { name: 'Enroll' }));
  await waitFor(() => expect(within(panel).getByRole('alert')).toHaveTextContent('enroll failed: 403 not an admin'));
  expect(enroll).toHaveBeenCalledWith('laptop', 'ws:curaos');
  refuse = false;
  fireEvent.click(within(panel).getByRole('button', { name: 'Enroll' }));
  await waitFor(() => expect(within(panel).getByLabelText('Enrollment token')).toHaveTextContent('tok-123'));
  expect(within(panel).getByLabelText('Install command')).toHaveTextContent('--machine laptop --token file:/dev/stdin');
  expect(within(panel).getByLabelText('Install command')).toHaveTextContent('--metrics-key mk-1');
  fireEvent.click(within(panel).getByRole('button', { name: 'Done' }));
  expect(screen.queryByRole('region', { name: 'Enroll a machine' })).toBeNull();
});

test('a live change refreshes pipeline runs and open machine enrollment options', async () => {
  let runCalls = 0;
  const runs = vi.fn(async () => {
    const title = ++runCalls === 1 ? 'old workflow' : 'new workflow';
    return [{ title, runs: [item('pl:1', title, 'open', 'Pipeline')] }];
  });
  const pipelineView = (reload: number) => <FleetView kind="Pipeline" fleet={fleet} runs={runs} reload={reload} now={NOW} />;
  const { rerender, unmount } = render(pipelineView(0));
  await screen.findByText('old workflow');
  rerender(pipelineView(1));
  await screen.findByText('new workflow');
  expect(runs).toHaveBeenCalledTimes(2);
  unmount();

  let placeCalls = 0;
  const places = vi.fn(async () => [item('proj:cp', 'Control plane', 'open', 'Project'), ...(++placeCalls > 1 ? [item('ws:new', 'new workspace', 'open', 'Workspace')] : [])]);
  const machineView = (reload: number) => <FleetView kind="Machine" fleet={fleet} now={NOW} places={places} reload={reload} />;
  const machine = render(machineView(0));
  fireEvent.click(screen.getByRole('button', { name: 'Enroll machine' }));
  const panel = screen.getByRole('region', { name: 'Enroll a machine' });
  const serves = within(panel).getByRole('combobox', { name: 'Serves' });
  await waitFor(() => expect(within(serves).getAllByRole('option').map((o) => o.textContent)).toEqual(['Nothing yet', 'Project: Control plane']));
  machine.rerender(machineView(1));
  await waitFor(() => expect(within(serves).getAllByRole('option').map((o) => o.textContent)).toEqual(['Nothing yet', 'Project: Control plane', 'Workspace: new workspace']));
  expect(places).toHaveBeenCalledTimes(2);
});

test('a member is not offered Enroll and reads why; an admin or owner, or solo, is', () => {
  const who = (mode: string, role: string): Whoami => ({
    person: 'person/m',
    authenticated: true,
    via: 'proxy',
    mode,
    memberships: [{ scope: 'tenant/acme', kind: 'Tenant', title: 'acme', role }],
  });
  const { rerender } = render(<FleetView kind="Machine" fleet={fleet} now={NOW} me={who('team', 'member')} />);
  expect(screen.queryByRole('button', { name: 'Enroll machine' })).toBeNull();
  expect(screen.getByText('Enrolling is for admins')).toBeInTheDocument();
  expect(screen.getByText(/This team deployment lets admins and owners enroll machines and onboard projects/)).toBeInTheDocument();
  expect(screen.getByRole('table', { name: 'Machines' })).toBeInTheDocument(); // the fleet itself still reads
  for (const me of [who('saas', 'admin'), who('team', 'owner'), who('solo', 'member')]) {
    rerender(<FleetView kind="Machine" fleet={fleet} now={NOW} me={me} />);
    expect(screen.getByRole('button', { name: 'Enroll machine' })).toBeInTheDocument();
    expect(screen.queryByText('Enrolling is for admins')).toBeNull();
  }
});

test('Runners lists every runner with its machine, state, queue, job, pool and last seen', () => {
  const open = vi.fn();
  render(<FleetView kind="Runner" fleet={fleet} onOpen={open} now={NOW} />);
  expect(screen.getByText('2 runners, 1 online, 2 jobs queued.')).toBeInTheDocument();
  const rows = within(screen.getByRole('table', { name: 'Runners' })).getAllByRole('row').slice(1);
  expect(rows[0]).toHaveTextContent('mkh-pc/r1');
  expect(rows[0]).toHaveTextContent('Busy');
  expect(rows[0]).toHaveTextContent('web-ci');
  expect(rows[0]).toHaveTextContent('curaos/web');
  expect(rows[0]).toHaveTextContent('186.3 GiB free');
  expect(rows[0]).toHaveTextContent('linux, x64');
  expect(rows[0]).toHaveTextContent('30s ago');
  expect(within(rows[0]).getByRole('img', { name: 'mkh-pc/r1 2 jobs queued' })).toBeInTheDocument();
  expect(rows[1]).toHaveTextContent('Offline');
  expect(rows[1]).toHaveTextContent('no active job');
  // An offline runner says why, muted beside its status and as the tooltip; a running one has no reason.
  expect(within(rows[1]).getByText('listener down')).toHaveAttribute('title', 'Offline: listener down');
  expect(within(rows[0]).getByText('Busy')).toHaveAttribute('title', 'Busy');
  fireEvent.click(rows[1]);
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 'agent:mkh-pc/r2' }));
});

test('historical unreported runners stay visible without claiming availability or an idle job', () => {
  const reported = fleet.machines![0];
  const legacy = item('runner/legacy', 'legacy runner', 'idle', 'Runner');
  const stopped = item('agent:stopped', 'stopped runner', 'stopped', 'Runner');
  const state = (unit: string) => ({ unit, lastSeen: '2026-09-23T11:59:30Z', job: null as never, disk: null as never, labels: [] });
  const historicalState = { ...state('legacy.service'), lastSeen: '', job: { name: 'historical-ci', repo: 'legacy/repo', runId: '17' } };
  const m = { ...reported, runners: [...reported.runners!, legacy, stopped], runnerState: { ...reported.runnerState, [legacy.id]: historicalState, [stopped.id]: state('stopped.service') } };
  const f = { ...fleet, machines: [m] };
  const open = vi.fn();
  const { rerender } = render(<FleetView kind="Runner" fleet={f} now={NOW} onOpen={open} />);
  expect(screen.getByText('4 runners, 1 online, 1 unreported, 2 jobs queued.')).toBeInTheDocument();
  const rows = within(screen.getByRole('table', { name: 'Runners' })).getAllByRole('row').slice(1);
  expect(rows).toHaveLength(4);
  const historical = rows.find((row) => row.textContent?.includes('legacy runner'))!;
  expect(within(historical).getByText('Unreported')).toBeInTheDocument();
  expect(within(historical).getByRole('cell', { name: 'not reported' })).toBeInTheDocument();
  expect(within(historical).queryByText('legacy/repo')).toBeNull();
  expect(within(historical).queryByText('historical-ci', { exact: false })).toBeNull();
  const stoppedRow = rows.find((row) => row.textContent?.includes('stopped runner'))!;
  expect(within(stoppedRow).getByText('Stopped')).toBeInTheDocument();
  expect(within(stoppedRow).getByRole('cell', { name: 'no active job' })).toBeInTheDocument();
  fireEvent.click(historical);
  expect(open).toHaveBeenCalledWith(legacy);
  expect(legacy.status).toBe('idle');
  const reportedLegacy = { ...m, runnerState: { ...m.runnerState, [legacy.id]: state('legacy.service') } };
  rerender(<FleetView kind="Runner" fleet={{ ...f, machines: [reportedLegacy] }} now={NOW} />);
  expect(screen.getByText('4 runners, 2 online, 2 jobs queued.')).toBeInTheDocument();
  expect(screen.queryByText('Unreported')).toBeNull();
  rerender(<FleetView kind="Machine" fleet={f} now={NOW} />);
  expect(within(screen.getByRole('table', { name: 'Machines' })).getByText('1/4')).toBeInTheDocument();
});

test('Pipelines lists each pipeline in scope with its latest state, recent runs and the latest-run counts', async () => {
  const runs = vi.fn(async () => [
    { title: 'CI control-plane', parent: 'repo/cp', runs: [{ ...item('pl:3', 'CI control-plane', 'open', 'Pipeline'), repository: 'control-plane' }, item('pl:2', 'CI control-plane', 'failed', 'Pipeline'), item('pl:1', 'CI control-plane', 'resolved', 'Pipeline')] },
    { title: 'nightly', runs: [item('pl:9', 'nightly', 'failed', 'Pipeline')] },
  ]);
  const open = vi.fn();
  render(<FleetView kind="Pipeline" fleet={fleet} scope="ws:curaos" runs={runs} onOpen={open} now={NOW} />);
  expect(screen.getByText(/1 running, 3 passed, 1 failed \(75% pass\)/)).toBeInTheDocument();
  const table = await screen.findByRole('table', { name: 'Pipelines' });
  expect(runs).toHaveBeenCalledWith('ws:curaos');
  const rows = within(table).getAllByRole('row').slice(1);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toHaveTextContent(/CI control-planepl:3Running/);
  expect(within(rows[0]).getByRole('list', { name: 'CI control-plane recent runs' })).toBeInTheDocument();
  expect(within(rows[0]).getAllByRole('listitem').map((li) => li.getAttribute('aria-label'))).toEqual(['pl:3 Running', 'pl:2 Failing', 'pl:1 Passed']);
  expect(rows[1]).toHaveTextContent(/nightlypl:9Failing/);
  fireEvent.click(rows[0]);
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 'pl:3' }));
});

test('Pipelines: an empty list and a failed load read as such', async () => {
  let fail = true;
  const runs = vi.fn(async () => {
    if (fail) throw new Error('pipeline runs request failed: 500');
    return [];
  });
  render(<FleetView kind="Pipeline" fleet={fleet} runs={runs} now={NOW} />);
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('pipeline runs request failed: 500'));
  fail = false;
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByText('No pipelines');
});

test('no machines or runners, a loading fleet and a failed fleet each read as such', () => {
  const empty: FleetHealth = { machines: [], queueDepth: 0, unhealthy: [], pipelines: { running: 0, passed: 0, failed: 0 } };
  const { rerender } = render(<FleetView kind="Machine" fleet={empty} now={NOW} />);
  expect(screen.getByText('No machines enrolled')).toBeInTheDocument();
  rerender(<FleetView kind="Runner" fleet={empty} now={NOW} />);
  expect(screen.getByText('No runners reported')).toBeInTheDocument();
  rerender(<FleetView kind="Runner" fleet={null} now={NOW} />);
  expect(screen.getByRole('status', { name: 'Loading runners' })).toBeInTheDocument();
  rerender(<FleetView kind="Machine" fleet={null} error="Error: fleet request failed: 502" now={NOW} />);
  expect(screen.getByRole('alert')).toHaveTextContent('fleet request failed: 502');
});
