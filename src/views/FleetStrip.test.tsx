import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import type { FleetHealth } from '../lib/api';
import { FleetStrip, fleetToCards, type FleetCard } from './FleetStrip';

const item = (id: string, kind: string, status: string) => ({ id, kind, title: id, status, blockedBy: 0, unblocks: 0 });
const report = (unit: string) => ({ unit, lastSeen: '2026-09-23T11:59:30Z', job: null as never, disk: null as never, labels: [] });
type M = NonNullable<FleetHealth['machines']>[number];
const machine = (id: string, over: Partial<M> = {}): M => ({
  machine: item(id, 'Machine', 'up'),
  runners: [],
  capabilities: [],
  health: {},
  healthy: true,
  queued: {},
  runnerState: {},
  ...over,
});
const fleet = (machines: M[], pipelines = { running: 1, passed: 9, failed: 1 }): FleetHealth => ({ machines, queueDepth: 0, unhealthy: [], pipelines });
const cardsOf = (...names: string[]) => fleetToCards(fleet(names.map((n) => machine(n))));
const pos = () => screen.getByLabelText('Fleet page position');
const names = () => screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'));

test('fleetToCards: a card per machine, then the runner queues (each runner with its queue) and pipelines', () => {
  const cards = fleetToCards(
    fleet([machine('mkh-pc', { runners: [item('r1', 'Runner', 'busy'), item('r2', 'Runner', 'idle')], queued: { r1: 2 }, capabilities: ['ci-runner'] }), machine('laptop', { runners: null, capabilities: null, healthy: false })]),
  );
  expect(cards.map((c) => c.id)).toEqual(['mkh-pc', 'laptop', 'runner-queues', 'pipelines']);
  expect(cards[0]).toMatchObject({ type: 'machine', capabilities: ['ci-runner'], healthy: true });
  expect(cards[1]).toMatchObject({ capabilities: [], healthy: false });
  expect((cards[2] as Extract<FleetCard, { type: 'queues' }>).runners.map((q) => [q.r.id, q.queued])).toEqual([
    ['r1', 2],
    ['r2', 0],
  ]);
  expect(fleetToCards({ machines: null, queueDepth: 0, unhealthy: [], pipelines: { running: 0, passed: 0, failed: 0 } })).toHaveLength(2);
});

test('shows at most 2 cards, advances 2 at a time, and wraps both ways', () => {
  render(<FleetStrip cards={cardsOf('mkh-pc', 'hetzner', 'laptop')} />);
  expect(names()).toEqual(['Machine mkh-pc', 'Machine hetzner']);
  expect(pos()).toHaveTextContent('1 of 3');
  fireEvent.click(screen.getByRole('button', { name: 'Next fleet cards' }));
  expect(names()).toEqual(['Machine laptop', 'Runner queues']);
  fireEvent.click(screen.getByRole('button', { name: 'Next fleet cards' }));
  expect(names()).toEqual(['Pipelines']);
  expect(pos()).toHaveTextContent('3 of 3');
  fireEvent.click(screen.getByRole('button', { name: 'Next fleet cards' }));
  expect(pos()).toHaveTextContent('1 of 3');
  fireEvent.click(screen.getByRole('button', { name: 'Previous fleet cards' }));
  expect(pos()).toHaveTextContent('3 of 3');
});

test('when the fleet shrinks under the current page, the pager clamps to the last page', () => {
  const { rerender } = render(<FleetStrip cards={cardsOf('a', 'b', 'c')} />);
  fireEvent.click(screen.getByRole('button', { name: 'Previous fleet cards' }));
  rerender(<FleetStrip cards={cardsOf()} />);
  expect(pos()).toHaveTextContent('1 of 1');
  expect(names()).toEqual(['Runner queues', 'Pipelines']);
});

test('filters machines by contribution kind and by health, keeping the summary cards and resetting the pager', () => {
  const cards = fleetToCards(
    fleet([
      machine('mkh-pc', { capabilities: ['ci-runner', 'compute'] }),
      machine('hetzner', { capabilities: ['compute'] }),
      machine('laptop', { capabilities: ['agent-execution'], healthy: false }),
      machine('nas', { capabilities: ['ci-runner'], healthy: false }),
    ]),
  );
  render(<FleetStrip cards={cards} />);
  fireEvent.click(screen.getByRole('button', { name: 'Next fleet cards' }));
  expect(pos()).toHaveTextContent('2 of 3');
  fireEvent.change(screen.getByLabelText('Contribution'), { target: { value: 'ci-runner' } });
  expect(pos()).toHaveTextContent('1 of 2');
  expect(names()).toEqual(['Machine mkh-pc', 'Machine nas']);
  fireEvent.change(screen.getByLabelText('Health'), { target: { value: 'down' } });
  expect(names()).toEqual(['Machine nas', 'Runner queues']);
  fireEvent.change(screen.getByLabelText('Health'), { target: { value: 'up' } });
  expect(names()).toEqual(['Machine mkh-pc', 'Runner queues']);
  expect(screen.getByRole('option', { name: 'agent-execution' })).toBeInTheDocument();
});

test('a machine card draws its CPU gauge and memory and disk meters, with the worst level as its status', () => {
  const m = machine('mkh-pc', {
    capabilities: ['ci-runner'],
    health: { cpu: 0.62, mem: 0.71, disk: 0.48 },
    runners: [item('r1', 'Runner', 'busy'), item('r2', 'Runner', 'offline')],
  });
  render(<FleetStrip cards={fleetToCards(fleet([m]))} />);
  const card = screen.getByRole('region', { name: 'Machine mkh-pc' });
  expect(within(card).getByRole('img', { name: 'CPU 62 percent, Healthy' })).toBeInTheDocument();
  expect(within(card).getByRole('img', { name: 'mkh-pc Mem 71 percent, Watch' })).toBeInTheDocument();
  expect(within(card).getByRole('img', { name: 'mkh-pc Disk 48 percent, Healthy' })).toBeInTheDocument();
  expect(card).toHaveTextContent('Watch');
  expect(card).toHaveTextContent('ci-runner');
  expect(card).toHaveTextContent('0 of 2 runners online.');
  // Its runners and their queues are listed in the card.
  expect(within(card).getByRole('img', { name: 'r1 0 jobs queued' })).toBeInTheDocument();
});

test('machine metric ages turn stale after two minutes while the strip is mounted', () => {
  const observedAt = '2026-09-26T12:00:00.000Z';
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(observedAt) + 2 * 60 * 1000 - 1);
  try {
    const m = machine('mkh-pc', {
      health: { cpu: 0.62, mem: 0.71, disk: 0.48 },
      healthObservedAt: { cpu: observedAt, mem: observedAt, disk: observedAt },
    });
    render(<FleetStrip cards={fleetToCards(fleet([m]))} />);
    const card = screen.getByRole('region', { name: 'Machine mkh-pc' });
    expect(within(card).getAllByText('2m ago')).toHaveLength(3);
    expect(within(card).queryByText('Stale · 2m ago')).toBeNull();

    act(() => { vi.advanceTimersByTime(2); });
    expect(within(card).getAllByText('Stale · 2m ago')).toHaveLength(3);
  } finally {
    vi.useRealTimers();
  }
});

test('IO stands in for disk; a down machine reads Down; a machine with no metrics says why and links the fix', () => {
  const cards = fleetToCards(
    fleet([
      machine('io-box', { health: { mem: 0.9, io: 0.2 } }),
      machine('dark', { machine: item('dark', 'Machine', 'down'), healthy: false, runners: [item('r', 'Runner', 'idle')] }),
    ]),
  );
  render(<FleetStrip cards={cards} />);
  const io = screen.getByRole('region', { name: 'Machine io-box' });
  expect(within(io).getByRole('img', { name: 'io-box IO 20 percent, Healthy' })).toBeInTheDocument();
  expect(io).toHaveTextContent('At limit');
  expect(io).toHaveTextContent('observe only');
  const dark = screen.getByRole('region', { name: 'Machine dark' });
  expect(dark).toHaveTextContent('Down');
  expect(dark).toHaveTextContent('No CPU, memory or disk yet');
  expect(dark).toHaveTextContent('0 of 1 runners online.');
  // No metrics still draws the design's gauge and meters, marked not reported.
  expect(within(dark).getByRole('img', { name: 'CPU not reported' })).toBeInTheDocument();
  expect(within(dark).getByRole('img', { name: 'dark Mem not reported' })).toBeInTheDocument();
  expect(within(dark).getByRole('link', { name: 'configure metrics' })).toHaveAttribute('href', '#/config');
});

test('an unhealthy machine with health still reads by its status; a healthy one with no metrics reads Up', () => {
  const cards = fleetToCards(fleet([machine('stale', { machine: item('stale', 'Machine', 'stale'), healthy: false, health: { cpu: 0.1 } }), machine('fresh')]));
  render(<FleetStrip cards={cards} />);
  expect(screen.getByRole('region', { name: 'Machine stale' })).toHaveTextContent('Stale');
  expect(screen.getByRole('region', { name: 'Machine fresh' })).toHaveTextContent('Up');
  expect(screen.getByRole('region', { name: 'Machine fresh' })).toHaveTextContent('0 of 0 runners online.');
});

test('machine and queue cards exclude stopped and unreported catalogue runners from online counts', () => {
  const runners = [item('managed', 'Runner', 'busy'), item('historical', 'Runner', 'idle'), item('stopped', 'Runner', 'stopped'), item('offline', 'Runner', 'offline')];
  const m = machine('host', { runners, runnerState: { managed: report('managed.service'), stopped: report('stopped.service'), offline: report('offline.service') } });
  render(<FleetStrip cards={fleetToCards(fleet([m]))} />);
  expect(screen.getByRole('region', { name: 'Machine host' })).toHaveTextContent('1 of 4 runners online');
  expect(screen.getByRole('region', { name: 'Runner queues' })).toHaveTextContent('1 of 4 online');
  expect(screen.getByRole('region', { name: 'Runner queues' })).toHaveTextContent('1 unreported');
  expect(runners[1].status).toBe('idle');
});

test('the queues card bars each runner, counts who is online and names the offline ones', () => {
  const runners = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => item(id, 'Runner', i === 0 ? 'offline' : 'busy'));
  const runnerState = Object.fromEntries(runners.map((r) => [r.id, report(`${r.id}.service`)]));
  const cards = fleetToCards(fleet([machine('m', { runners, runnerState, queued: { b: 3 } })])).filter((c) => c.type !== 'machine');
  render(<FleetStrip cards={cards} />);
  const q = screen.getByRole('region', { name: 'Runner queues' });
  expect(q).toHaveTextContent('5 of 6 online');
  expect(within(q).getByRole('img', { name: 'b 3 jobs queued' })).toBeInTheDocument();
  expect(within(q).getAllByRole('img')).toHaveLength(5);
  expect(q).toHaveTextContent('a offline; 1 more in Runners.');
});

test('with no runners the queues card says how to get some', () => {
  render(<FleetStrip cards={cardsOf()} />);
  expect(screen.getByRole('region', { name: 'Runner queues' })).toHaveTextContent('No runners reported');
});

test('the pipelines card shows the pass rate and the counts, or says no run finished', () => {
  const { rerender } = render(<FleetStrip cards={fleetToCards(fleet([], { running: 2, passed: 9, failed: 1 })).slice(1)} />);
  const p = () => screen.getByRole('region', { name: 'Pipelines' });
  expect(p()).toHaveTextContent('90%pass rate');
  expect(p()).toHaveTextContent('2 running9 passed1 failed');
  rerender(<FleetStrip cards={fleetToCards(fleet([], { running: 0, passed: 1, failed: 1 })).slice(1)} />);
  expect(p()).toHaveTextContent('50%');
  rerender(<FleetStrip cards={fleetToCards(fleet([], { running: 1, passed: 0, failed: 0 })).slice(1)} />);
  expect(p()).toHaveTextContent('no finished runs');
});

test('links out to the configured status page and dashboards, by name', () => {
  render(<FleetStrip cards={cardsOf()} links={{ grafana: 'https://grafana.example', gatus: 'https://status.example' }} />);
  expect(screen.getByRole('link', { name: 'gatus' })).toHaveAttribute('href', 'https://status.example');
  expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['gatus', 'grafana']);
});

test('loading and failure are stated, never shown as an empty fleet', () => {
  const { rerender } = render(<FleetStrip cards={null} />);
  expect(screen.getByRole('status')).toHaveTextContent('Loading fleet');
  rerender(<FleetStrip cards={null} error="Error: fleet request failed: 502" />);
  expect(screen.getByRole('alert')).toHaveTextContent('Fleet unavailable: fleet request failed: 502');
});
