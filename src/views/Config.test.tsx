import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { Config } from './Config';
import type { Settings } from '../lib/api';

const settings: Settings = {
  mode: 'solo',
  isolation: 'shared',
  addr: ':8080',
  storePath: 'rice-observe.db',
  sources: [{ name: 'gh', kind: 'github', repo: 'acme/app' }],
  slos: [],
};

test('renders the running configuration', async () => {
  render(<Config load={async () => settings} loadDeps={async () => []} />);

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
      loadDeps={async () => []}
    />,
  );

  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('boom'));
});

test('edits and saves through PUT with the token, never persisting it', async () => {
  const save = vi.fn(async (c: Settings) => c);
  render(<Config load={async () => settings} loadDeps={async () => []} save={save} />);
  await screen.findByRole('form', { name: 'Edit configuration' });

  fireEvent.change(screen.getByLabelText('Mode'), { target: { value: 'team' } });
  fireEvent.change(screen.getByLabelText('Token'), { target: { value: 's3cret' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Saved'));
  expect(save).toHaveBeenCalledWith({ ...settings, mode: 'team' }, 's3cret');
  expect(JSON.stringify({ ...localStorage })).not.toContain('s3cret');
});

test('a rejected save shows the error inline', async () => {
  const save = vi.fn(async () => {
    throw new Error('config save failed: 401 unauthorized');
  });
  render(<Config load={async () => settings} loadDeps={async () => []} save={save} />);
  await screen.findByRole('form', { name: 'Edit configuration' });
  fireEvent.change(screen.getByLabelText('Token'), { target: { value: 'bad' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('401 unauthorized'));
});

test('lists each capability with its chosen backend and mode', async () => {
  render(
    <Config
      load={async () => settings}
      loadDeps={async () => [
        { capability: 'search', mode: 'off', chosen: '', external: false },
        { capability: 'metrics', mode: 'auto', chosen: 'victoriametrics', external: true },
      ]}
    />,
  );
  await waitFor(() => expect(screen.getByText('Capabilities')).toBeInTheDocument());
  expect(screen.getByText('disabled (off)')).toBeInTheDocument();
  expect(screen.getByText('victoriametrics (auto)')).toBeInTheDocument();
});
