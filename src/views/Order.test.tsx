import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { Order } from './Order';
import type { Item } from '../lib/api';

const it = (id: string): Item => ({ id, kind: 'Issue', title: `t ${id}`, status: 'open', blockedBy: 0, unblocks: 0 });

test('keeps the served order, lists cycles, and refetches per chosen kind', async () => {
  const load = vi.fn(async (kind: string) =>
    kind === 'Issue' ? { ordered: [it('b'), it('a')], cyclic: [it('c')] } : { ordered: [it('r1')], cyclic: [] },
  );
  render(<Order scope="ws/1" load={load} />);

  const ordered = await screen.findByRole('list', { name: 'Ordered' });
  const rows = within(ordered).getAllByRole('listitem');
  expect(rows[0]).toHaveTextContent('t b');
  expect(rows[1]).toHaveTextContent('t a');
  expect(within(screen.getByRole('list', { name: 'Cyclic' })).getByText('t c')).toBeInTheDocument();
  expect(load).toHaveBeenCalledWith('Issue', 'ws/1');

  fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'Release' } });
  await waitFor(() => expect(screen.getByText('t r1')).toBeInTheDocument());
  expect(load).toHaveBeenCalledWith('Release', 'ws/1');
});

test('a failed load shows its error, and a kind with no rows says there is nothing to order', async () => {
  const load = vi.fn(async (kind: string) => {
    if (kind === 'Issue') throw new Error('Issue request failed: 500');
    return { ordered: [], cyclic: [] };
  });
  render(<Order load={load} />);
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Issue request failed: 500'));
  fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'Release' } });
  await screen.findByText('Nothing to order.');
  expect(screen.queryByRole('alert')).toBeNull();
});
