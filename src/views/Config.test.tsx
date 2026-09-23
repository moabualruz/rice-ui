import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { Config } from './Config';
import type { DepStatus, Settings } from '../lib/api';

const settings: Settings = {
  mode: 'solo',
  isolation: 'shared',
  addr: ':8080',
  storePath: 'rice-observe.db',
  sources: [{ name: 'gh', kind: 'github', repo: 'acme/app', tokenEnv: 'RICE_GITHUB_TOKEN' }],
  slos: [{ id: 'api-latency', target: 'repo:api', objective: 0.999, window: '30d', sliQuery: 'q' }],
  views: [{ id: 'mine', title: 'Mine', op: 'frontier', scope: 'ws:a', status: 'Ready' }],
};
const deps: DepStatus[] = [
  { capability: 'search', chosen: 'fts5', mode: 'auto', reason: 'built in', external: false, failed: false },
  { capability: 'metrics', chosen: '', mode: 'auto', reason: 'RICE_VM_URL unset', external: true, failed: false },
];
const key = () => screen.getByLabelText('Admin key', { selector: 'input' });

test('renders every section from the running configuration', async () => {
  render(<Config load={async () => settings} loadDeps={async () => deps} />);
  expect(await screen.findByLabelText('Mode')).toHaveValue('solo');
  expect(screen.getByLabelText('Store')).toHaveValue('rice-observe.db');
  expect(screen.getByRole('table', { name: 'Sources' })).toHaveTextContent('ghgithubacme/appRICE_GITHUB_TOKEN');
  const caps = await screen.findByRole('table', { name: 'Capabilities' });
  expect(within(caps).getByText('fts5')).toHaveAttribute('data-tone', 'ready');
  expect(within(caps).getByText('unavailable')).toHaveAttribute('data-tone', 'blocked');
  expect(screen.getByRole('table', { name: 'SLOs' })).toHaveTextContent('api-latencyrepo:api0.99930d');
  expect(screen.getByRole('table', { name: 'Saved views' })).toHaveTextContent('Minefrontier');
});

test('empty sources, SLOs and views say where to add them; a missing capability report says so', async () => {
  render(<Config load={async () => ({ ...settings, sources: [], slos: [], views: [] })} loadDeps={async () => Promise.reject(new Error('x'))} />);
  expect(await screen.findByText('No sources configured')).toBeInTheDocument();
  expect(screen.getByText('No SLOs')).toBeInTheDocument();
  expect(screen.getByText('No saved views')).toBeInTheDocument();
  expect(screen.getByText('No capability report')).toBeInTheDocument();
});

test('a failed load reads as such and retries', async () => {
  let fail = true;
  const load = vi.fn(async () => {
    if (fail) throw new Error('config request failed: 500');
    return settings;
  });
  render(<Config load={load} loadDeps={async () => []} />);
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('config request failed: 500'));
  fail = false;
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByLabelText('Mode')).toHaveValue('solo');
});

// Only the edited keys are sent: PUT patches the file, and echoing the served values back would bake
// env overrides (RICE_STORE_PATH, ...) into it.
test('saves only the changed runtime keys with the admin key, which is never stored', async () => {
  const save = vi.fn(async () => settings);
  render(<Config load={async () => settings} loadDeps={async () => []} save={save} />);
  const saveBtn = await screen.findByRole('button', { name: 'Save runtime' });
  expect(saveBtn).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Address'), { target: { value: ':9090' } });
  fireEvent.change(key(), { target: { value: 'k3y' } });
  fireEvent.click(saveBtn);
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('apply on the next restart'));
  expect(save).toHaveBeenCalledWith({ addr: ':9090' }, 'k3y');
  expect(JSON.stringify(localStorage)).not.toContain('k3y');
});

test('a refused runtime save shows the server reason', async () => {
  const save = vi.fn(async () => {
    throw new Error('config save failed: 401 bad key');
  });
  render(<Config load={async () => settings} loadDeps={async () => []} save={save} />);
  fireEvent.change(await screen.findByLabelText('Mode'), { target: { value: 'team' } });
  fireEvent.change(key(), { target: { value: 'k' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save runtime' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('config save failed: 401 bad key'));
});

test('adding a source PUTs the whole list with the new one, naming its token env, and clears the form', async () => {
  const save = vi.fn(async () => settings);
  render(<Config load={async () => settings} loadDeps={async () => []} save={save} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  fireEvent.change(key(), { target: { value: 'k' } });
  fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'gl' } });
  fireEvent.change(within(form).getByLabelText('Kind'), { target: { value: 'gitlab' } });
  fireEvent.change(within(form).getByLabelText('Repository'), { target: { value: 'grp/proj' } });
  fireEvent.change(within(form).getByLabelText('Endpoint (optional)'), { target: { value: 'https://gl.example' } });
  fireEvent.change(within(form).getByLabelText(/Token env/), { target: { value: 'RICE_SOURCE_GL_TOKEN' } });
  fireEvent.click(within(form).getByRole('button', { name: 'Add source' }));
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('sources apply on the next restart'));
  expect(save).toHaveBeenCalledWith(
    { sources: [settings.sources[0], { name: 'gl', kind: 'gitlab', repo: 'grp/proj', endpoint: 'https://gl.example', tokenEnv: 'RICE_SOURCE_GL_TOKEN' }] },
    'k',
  );
  expect(within(screen.getByRole('table', { name: 'Sources' })).getByText('gl')).toBeInTheDocument();
  expect(within(form).getByLabelText('Name')).toHaveValue('');
});

test('a duplicate name cannot be added; removing a source PUTs the list without it; a refusal keeps it', async () => {
  let refuse = false;
  const save = vi.fn(async () => {
    if (refuse) throw new Error('config save failed: 400 unknown kind');
    return settings;
  });
  render(<Config load={async () => settings} loadDeps={async () => []} save={save} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  fireEvent.change(key(), { target: { value: 'k' } });
  fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'gh' } });
  expect(within(form).getByRole('button', { name: 'Add source' })).toBeDisabled();

  fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'x' } });
  refuse = true;
  fireEvent.click(within(form).getByRole('button', { name: 'Add source' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('400 unknown kind'));
  expect(within(form).getByLabelText('Name')).toHaveValue('x');

  refuse = false;
  fireEvent.click(screen.getByRole('button', { name: 'Remove gh' }));
  await waitFor(() => expect(save).toHaveBeenLastCalledWith({ sources: [] }, 'k'));
  expect(await screen.findByText('No sources configured')).toBeInTheDocument();
});
