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
  views: [],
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

// Only the edited keys are sent: PUT patches the file, and echoing the served values back would bake
// env overrides (RICE_STORE_PATH, ...) into it.
test('edits and saves only the changed keys through PUT with the admin key, never persisting it', async () => {
  const save = vi.fn(async (c: Partial<Settings>) => c);
  render(<Config load={async () => settings} loadDeps={async () => []} save={save} />);
  await screen.findByRole('form', { name: 'Edit configuration' });

  fireEvent.change(screen.getByLabelText('Mode'), { target: { value: 'team' } });
  fireEvent.change(screen.getByLabelText('Admin key'), { target: { value: 's3cret' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Saved'));
  expect(save).toHaveBeenCalledWith({ mode: 'team' }, 's3cret');
  expect(JSON.stringify({ ...localStorage })).not.toContain('s3cret');
});

test('a rejected save shows the error inline', async () => {
  const save = vi.fn(async () => {
    throw new Error('config save failed: 401 unauthorized');
  });
  render(<Config load={async () => settings} loadDeps={async () => []} save={save} />);
  await screen.findByRole('form', { name: 'Edit configuration' });
  fireEvent.change(screen.getByLabelText('Admin key'), { target: { value: 'bad' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('401 unauthorized'));
});

test('lists each capability with its backend, mode and the reason it was chosen', async () => {
  render(
    <Config
      load={async () => settings}
      loadDeps={async () => [
        { capability: 'search', mode: 'off', chosen: 'fts5', external: false, reason: 'forced to the basic alternative' },
        { capability: 'metrics', mode: 'auto', chosen: 'victoriametrics', external: true, reason: 'victoriametrics configured and healthy' },
        { capability: 'notify', mode: 'ntfy', chosen: '', external: false, reason: 'forced, but ntfy is not configured', failed: true },
      ]}
    />,
  );
  await waitFor(() => expect(screen.getByText('Capabilities')).toBeInTheDocument());
  expect(screen.getByText('fts5 (off): forced to the basic alternative')).toBeInTheDocument();
  expect(screen.getByText('victoriametrics (auto): victoriametrics configured and healthy')).toBeInTheDocument();
  expect(screen.getByText('unavailable (ntfy): forced, but ntfy is not configured')).toBeInTheDocument();
});

test('a failing capability report still shows the configuration', async () => {
  render(
    <Config
      load={async () => settings}
      loadDeps={async () => {
        throw new Error('deps request failed: 500');
      }}
    />,
  );
  await waitFor(() => expect(screen.getByText('solo')).toBeInTheDocument());
  expect(screen.queryByRole('alert')).toBeNull();
});
