import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { ContextPanel } from './ContextPanel';
import type { Context } from '../lib/api';

const ctx: Context = {
  item: { id: 'iss/1', kind: 'Issue', title: 'the work', status: 'open', blockedBy: 1, unblocks: 0 },
  blockers: [{ id: 'iss/0', kind: 'Issue', title: 'blocker', status: 'open', blockedBy: 0, unblocks: 1 }],
  related: [{ rel: 'depends-on', item: { id: 'adr/1', kind: 'ADR', title: 'a decision', status: 'open', blockedBy: 0, unblocks: 0 } }],
};

test('renders item, blockers, and related', async () => {
  render(<ContextPanel id="iss/1" onBack={() => {}} load={async () => ctx} />);
  await waitFor(() => expect(screen.getByText(/the work/)).toBeInTheDocument());
  expect(screen.getByText(/blocker/)).toBeInTheDocument();
  expect(screen.getByText(/depends-on/)).toBeInTheDocument();
  expect(screen.getByText(/a decision/)).toBeInTheDocument();
});

test('back button fires onBack', async () => {
  const onBack = vi.fn();
  render(<ContextPanel id="iss/1" onBack={onBack} load={async () => ctx} />);
  fireEvent.click(screen.getByRole('button', { name: /back/ }));
  expect(onBack).toHaveBeenCalled();
});
