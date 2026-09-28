import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { Order } from './Order';
import type { Item } from '../lib/api';

const it = (id: string, extra: Partial<Item> = {}): Item => ({ id, kind: 'Issue', title: `t ${id}`, status: 'open', blockedBy: 0, unblocks: 0, ...extra });

test('keeps the served order, numbers it, lists cycles apart, and refetches per chosen kind', async () => {
  const load = vi.fn(async (kind: string) =>
    kind === 'Issue' ? { ordered: [it('b', { repository: 'web' }), it('a', { blockedBy: 1 })], cyclic: [it('c')] } : { ordered: [it('r1', { kind: 'Release' })], cyclic: [] },
  );
  render(<Order scope="ws/1" load={load} />);
  expect(screen.getByRole('heading', { level: 1, name: 'Order' })).toBeInTheDocument();
  const ordered = await screen.findByRole('table', { name: 'Ordered' });
  const rows = within(ordered).getAllByRole('row').slice(1);
  expect(rows[0]).toHaveTextContent('1t bb · webReady');
  expect(rows[1]).toHaveTextContent('2t aaBlocked');
  expect(within(screen.getByRole('table', { name: 'Cyclic' })).getByText('t c')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: /In a cycle \(1\)/ })).toBeInTheDocument();
  expect(load).toHaveBeenCalledWith('Issue', 'ws/1');

  fireEvent.click(within(screen.getByRole('group', { name: 'Kind' })).getByRole('button', { name: 'Release' }));
  await waitFor(() => expect(screen.getByText('t r1')).toBeInTheDocument());
  expect(load).toHaveBeenCalledWith('Release', 'ws/1');
  expect(screen.queryByRole('table', { name: 'Cyclic' })).toBeNull();
});

test('a row opens by click or Enter', async () => {
  const onSelect = vi.fn();
  render(<Order load={async () => ({ ordered: [it('a')], cyclic: [] })} onSelect={onSelect} />);
  const row = within(await screen.findByRole('table', { name: 'Ordered' })).getAllByRole('row')[1];
  fireEvent.click(row);
  fireEvent.keyDown(row, { key: 'Enter' });
  expect(onSelect).toHaveBeenCalledTimes(2);
  expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
});

test('a failed load shows its error with a retry, and a kind with no rows says there is nothing to order', async () => {
  let fail = true;
  const load = vi.fn(async () => {
    if (fail) throw new Error('Issue request failed: 500');
    return { ordered: [], cyclic: [] };
  });
  render(<Order load={load} />);
  expect(screen.getByRole('status', { name: 'Loading order' })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Issue request failed: 500'));
  fail = false;
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByText('Nothing to order');
  expect(screen.queryByRole('alert')).toBeNull();
});

test('reload refetches the selected kind and preserves that selection', async () => {
  const load = vi.fn(async (kind: string) => ({ ordered: [it(kind === 'Release' ? 'r1' : 'i1', { kind })], cyclic: [] }));
  const { rerender } = render(<Order load={load} reload={0} />);
  await screen.findByText('t i1');
  fireEvent.click(within(screen.getByRole('group', { name: 'Kind' })).getByRole('button', { name: 'Release' }));
  await screen.findByText('t r1');

  rerender(<Order load={load} reload={1} />);

  await waitFor(() => expect(load).toHaveBeenCalledTimes(3));
  expect(load).toHaveBeenLastCalledWith('Release', '');
  expect(screen.getByText('t r1')).toBeInTheDocument();
});
