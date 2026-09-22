import { render, screen, waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';

import { ItemView } from './ItemView';
import type { Item } from '../lib/api';

const items: Item[] = [
  { id: 'i1', kind: 'Issue', title: 'wire the adapter', status: 'open', blockedBy: 0, unblocks: 2 },
];

test('renders rows from the injected loader', async () => {
  render(<ItemView load={async () => items} />);
  await waitFor(() => expect(screen.getByText('wire the adapter')).toBeInTheDocument());
});

test('shows the empty message when the list is empty', async () => {
  render(<ItemView load={async () => []} empty="No failures." />);
  await waitFor(() => expect(screen.getByText('No failures.')).toBeInTheDocument());
});

test('shows an alert when the loader fails', async () => {
  render(
    <ItemView
      load={async () => {
        throw new Error('boom');
      }}
    />,
  );
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('boom'));
});
