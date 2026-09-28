import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { Activity } from './Activity';
import type { ChangeEvent } from '../lib/api';
import { publishLiveMessage } from '../lib/live';

const NOW = Date.parse('2026-09-22T10:05:00Z');
const events: ChangeEvent[] = [
  { id: 2, ts: '2026-09-22T10:01:00Z', kind: 'set-status', summary: 'set-status iss/1 = done', actor: 'person/claude', nodes: ['github:o/r:issue/7'] },
  { id: 1, ts: '2026-09-22T10:00:00Z', kind: 'upsert-node', summary: 'upsert-node iss/1' },
];
const rows = () => within(screen.getByRole('table', { name: 'Activity' })).getAllByRole('row').slice(1);

test('lists changes newest first as served, with when, kind, who and the nodes', async () => {
  const open = vi.fn();
  render(<Activity load={async () => events} onOpen={open} now={NOW} />);
  await screen.findByRole('table', { name: 'Activity' });
  expect(screen.getByRole('heading', { level: 1, name: 'Activity' })).toBeInTheDocument();
  expect(rows()[0]).toHaveTextContent('4m ago');
  expect(rows()[0]).toHaveTextContent('set-status iss/1 = done');
  expect(rows()[0]).toHaveTextContent('person/claude');
  // A change with no actor is the system's.
  expect(rows()[1]).toHaveTextContent('system');
  fireEvent.click(within(rows()[0]).getByRole('button', { name: '#7' }));
  expect(open).toHaveBeenCalledWith({ id: 'github:o/r:issue/7', kind: '', title: 'github:o/r:issue/7', status: '', blockedBy: 0, unblocks: 0 });
});

test('the actor and kind filters refetch matching events from the server', async () => {
  const load = vi.fn(async (_limit?: number, f: { actor?: string; kind?: string } = {}) =>
    events.filter((event) => (!f.actor || event.actor === f.actor) && (!f.kind || event.kind === f.kind)),
  );
  render(<Activity load={load} now={NOW} />);
  await screen.findByRole('table', { name: 'Activity' });
  expect(load).toHaveBeenCalledWith(50, {});
  fireEvent.change(screen.getByLabelText('Actor'), { target: { value: 'person/claude' } });
  await waitFor(() => expect(load).toHaveBeenLastCalledWith(50, { actor: 'person/claude' }));
  await waitFor(() => expect(rows()).toHaveLength(1));
  // The actor stays offered after filtering to it.
  expect(screen.getByRole('option', { name: 'person/claude' })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Actor'), { target: { value: '' } });
  await waitFor(() => expect(rows()).toHaveLength(2));
  fireEvent.change(screen.getByLabelText('Change kind'), { target: { value: 'upsert-node' } });
  await waitFor(() => expect(load).toHaveBeenLastCalledWith(50, { kind: 'upsert-node' }));
  await waitFor(() => expect(rows()).toHaveLength(1));
  expect(rows()[0]).toHaveTextContent('upsert-node iss/1');
});

test('Load more raises the limit by a page when a full page came back', async () => {
  const page = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i, ts: 'x', kind: 'k', summary: `e${i}` }));
  const load = vi.fn(async (limit = 50) => page(limit));
  render(<Activity load={load} now={NOW} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));
  await waitFor(() => expect(load).toHaveBeenLastCalledWith(100, {}));
});

test('refetches when a snapshot reconciliation is requested', async () => {
  let n = 0;
  const load = async () => [{ id: ++n, ts: 't', kind: 'k', summary: `event ${n}` }];
  const { rerender } = render(<Activity load={load} reconcile={0} />);
  await screen.findByText('event 1');
  rerender(<Activity load={load} reconcile={1} />);
  await waitFor(() => expect(screen.getByText('event 2')).toBeInTheDocument());
});

test('inserts a pushed event without refetching the activity query', async () => {
  const load = vi.fn(async () => events);
  render(<Activity load={load} now={NOW} />);
  await screen.findByRole('table', { name: 'Activity' });

  act(() => publishLiveMessage({
    schemaVersion: 1,
    cursor: 3,
    id: 3,
    ts: '2026-09-22T10:04:00Z',
    kind: 'machine_health',
    summary: 'machine health updated',
    actor: '',
    nodes: ['agent:mkh-pc'],
  }));

  expect(await screen.findByText('machine health updated')).toBeInTheDocument();
  expect(load).toHaveBeenCalledTimes(1);
  expect(rows()[0]).toHaveTextContent('machine_health');
});

test('inserts a pushed title update without refetching the activity query', async () => {
  const load = vi.fn(async () => events);
  render(<Activity load={load} now={NOW} />);
  await screen.findByRole('table', { name: 'Activity' });

  act(() => publishLiveMessage({
    schemaVersion: 1,
    cursor: 4,
    id: 4,
    ts: '2026-09-22T10:05:00Z',
    kind: 'title_update',
    summary: 'workspace title changed',
    actor: 'person/alice',
    nodes: ['workspace/1'],
  }));

  expect(await screen.findByText('workspace title changed')).toBeInTheDocument();
  expect(load).toHaveBeenCalledTimes(1);
  expect(rows()[0]).toHaveTextContent('title_update');
});

test('an empty log, loading and a failed load with retry read as such', async () => {
  let fail = true;
  const load = vi.fn(async () => {
    if (fail) throw new Error('events request failed: 500');
    return [];
  });
  render(<Activity load={load} />);
  expect(screen.getByRole('status', { name: 'Loading activity' })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('events request failed: 500'));
  fail = false;
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByText('No activity yet');
});

test('an actor preset (a Person page) loads that actor trail first and offers it', async () => {
  const load = vi.fn(async () => []);
  render(<Activity load={load} now={NOW} actor="person/ana" />);
  await waitFor(() => expect(load).toHaveBeenCalledWith(50, { actor: 'person/ana' }));
  // The filters render once the load resolves, not when it is called: a loaded host sees the gap.
  expect(await screen.findByLabelText('Actor')).toHaveValue('person/ana');
});
