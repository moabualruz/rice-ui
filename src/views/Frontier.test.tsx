import { render, screen, waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';

import { Frontier } from './Frontier';
import type { Item } from '../lib/api';

const items: Item[] = [
  { id: 'i1', kind: 'Issue', title: 'wire the adapter', status: 'open', blockedBy: 0, unblocks: 2 },
  { id: 'i2', kind: 'PullRequest', title: 'ship it', status: 'open', blockedBy: 1, unblocks: 0 },
];

test('renders a row per frontier item', async () => {
  render(<Frontier load={async () => items} />);

  await waitFor(() => expect(screen.getByText('wire the adapter')).toBeInTheDocument());
  expect(screen.getByText('ship it')).toBeInTheDocument();
  expect(screen.getByText('PullRequest')).toBeInTheDocument();
});

test('shows an alert when the load fails', async () => {
  render(
    <Frontier
      load={async () => {
        throw new Error('boom');
      }}
    />,
  );

  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('boom'));
});
