import { render, screen, waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';

import { Config } from './Config';
import type { Settings } from '../lib/api';

const settings: Settings = {
  mode: 'solo',
  isolation: 'shared',
  addr: ':8080',
  storePath: 'rice-observe.db',
  sources: [{ name: 'gh', kind: 'github', repo: 'acme/app' }],
};

test('renders the running configuration', async () => {
  render(<Config load={async () => settings} />);

  await waitFor(() => expect(screen.getByText('solo')).toBeInTheDocument());
  expect(screen.getByText('rice-observe.db')).toBeInTheDocument();
  expect(screen.getByText('gh (github: acme/app)')).toBeInTheDocument();
});

test('shows an alert when the config load fails', async () => {
  render(
    <Config
      load={async () => {
        throw new Error('boom');
      }}
    />,
  );

  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('boom'));
});
