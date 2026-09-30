import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { Config } from './Config';
import type { DepStatus, Settings } from '../lib/api';
import { publishLiveMessage } from '../lib/live';

const settings: Settings = {
  mode: 'solo',
  isolation: 'shared',
  addr: ':8080',
  storePath: 'rice-observe.db',
  sources: [{ name: 'gh', kind: 'github', repo: 'acme/app', tokenEnv: 'RICE_GITHUB_TOKEN' }],
  slos: [{ id: 'api-latency', target: 'repo:api', objective: 0.999, window: '30d', sliQuery: 'q' }],
  views: [{ id: 'mine', title: 'Mine', op: 'frontier', scope: 'ws:a', status: 'Ready' }],
  workspaces: [],
  defaultWorkspaces: [{ name: 'acme', repos: ['github:acme/*'] }],
  retention: { snapshots: '27w', events: 'off', metrics: '90d' },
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
  expect(screen.getByRole('table', { name: 'Sources' })).toHaveTextContent('ghgithubacme/app');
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

test('a caller who may not read the config reads a notice, not empty sections', async () => {
  const restricted: Settings = { ...settings, mode: 'team', addr: '', storePath: '', sources: [], slos: [], defaultWorkspaces: [], retention: undefined, restricted: true };
  render(<Config load={async () => restricted} loadDeps={async () => []} loadHealth={async () => ({ sources: [] })} />);
  expect(await screen.findByText('Config is for admins')).toBeInTheDocument();
  expect(screen.getByText(/This team deployment shows its configuration to admins and owners of a tenant/)).toBeInTheDocument();
  expect(screen.queryByLabelText('Mode')).not.toBeInTheDocument();
  expect(screen.queryByRole('form', { name: 'Edit retention' })).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Admin key', { selector: 'input' })).not.toBeInTheDocument();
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

test('retention periods are editable and saved as one admin-only settings patch', async () => {
  const save = vi.fn(async () => settings);
  render(<Config load={async () => settings} loadDeps={async () => []} save={save} />);
  const form = await screen.findByRole('form', { name: 'Edit retention' });
  const snapshots = within(form).getByLabelText('Snapshots');
  const events = within(form).getByLabelText('Events');
  const metrics = within(form).getByLabelText('Metrics');
  expect(snapshots).toHaveValue('27w');
  expect(events).toHaveValue('off');
  expect(metrics).toHaveValue('90d');
  const saveButton = within(form).getByRole('button', { name: 'Save retention' });
  expect(saveButton).toBeDisabled();

  fireEvent.change(key(), { target: { value: 'admin-key' } });
  fireEvent.change(snapshots, { target: { value: '12w' } });
  fireEvent.change(events, { target: { value: '14d' } });
  fireEvent.change(metrics, { target: { value: '120d' } });
  fireEvent.click(saveButton);
  await waitFor(() => expect(save).toHaveBeenCalledWith({ retention: { snapshots: '12w', events: '14d', metrics: '120d' } }, 'admin-key'));
  expect(await screen.findByRole('status')).toHaveTextContent('Saved retention.');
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

test('a live refresh keeps edited runtime fields and applies unrelated server changes', async () => {
  const remote = { ...settings, addr: ':8181', isolation: 'isolated' };
  const load = vi.fn().mockResolvedValueOnce(settings).mockResolvedValueOnce(remote);
  const loadDeps = vi.fn(async () => deps);
  const loadHealth = vi.fn(async () => ({ sources: [] }));
  const props = { load, loadDeps, loadHealth };
  const { rerender } = render(<Config {...props} reload={0} />);

  const address = await screen.findByLabelText('Address');
  fireEvent.change(address, { target: { value: ':9090' } });
  rerender(<Config {...props} reload={1} />);

  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(screen.getByLabelText('Address')).toHaveValue(':9090');
  expect(screen.getByLabelText('Isolation')).toHaveValue('isolated');
});

test('a pushed saved-view change refreshes the configuration view list', async () => {
  const remote: Settings = { ...settings, views: [...settings.views, { id: 'team', title: 'Team', op: 'frontier', scope: 'ws:b', status: 'Ready' }] };
  const load = vi.fn().mockResolvedValueOnce(settings).mockResolvedValueOnce(remote);
  render(<Config load={load} loadDeps={async () => []} />);
  await screen.findByRole('table', { name: 'Saved views' });

  act(() => publishLiveMessage({
    schemaVersion: 1,
    cursor: 5,
    id: 5,
    ts: '2026-09-26T10:00:00Z',
    kind: 'view',
    summary: 'saved view changed',
    actor: 'person/alice',
    nodes: ['view/team'],
  }));

  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(await screen.findByRole('table', { name: 'Saved views' })).toHaveTextContent('Teamfrontier');
});

const health = async () => ({
  sources: [
    // A health row is named by its sync source id; config names the entry it belongs to.
    { name: 'github:acme/app', config: 'gh', failing: false, stale: false, hits: 3, charged: 1, items: 4, notModified: 2, bytes: 0, lastSuccess: '2026-09-23T10:00:00Z' },
    { name: 'gitlab:g/p', config: 'gl', failing: true, stale: true, hits: 0, charged: 0, items: 0, notModified: 0, bytes: 0, lastError: '401 bad token' },
    { name: 'github:o/o', config: 'old', failing: false, stale: true, hits: 0, charged: 0, items: 0, notModified: 0, bytes: 0, lastSuccess: '2026-09-20T12:00:00Z' },
    { name: 'github:n/n', config: 'new', failing: false, stale: false, hits: 0, charged: 0, items: 0, notModified: 0, bytes: 0 },
    { name: 'github:z/z', failing: false, stale: false, hits: 0, charged: 0, items: 0, notModified: 0, bytes: 0, lastSuccess: '2026-09-23T11:00:00Z' },
  ],
});
const now = Date.parse('2026-09-23T12:00:00Z');

test('each source shows its sync health and where its token lives', async () => {
  const sources = [
    { name: 'gh', kind: 'github', repo: 'acme/app', tokenEnv: 'RICE_GITHUB_TOKEN' },
    { name: 'gl', kind: 'gitlab', repo: 'g/p', token: 'bao://kv/rice/gl#token' },
    { name: 'old', kind: 'github', repo: 'o/o' },
    { name: 'new', kind: 'github', repo: 'n/n' },
    { name: 'none', kind: 'github', repo: 'z/z' },
  ];
  render(<Config load={async () => ({ ...settings, sources })} loadDeps={async () => []} loadHealth={health} now={now} />);
  const row = async (name: string) => (await screen.findByRole('cell', { name })).closest('tr')!;
  await waitFor(async () => expect(await row('gh')).toHaveTextContent('synced 2h ago'));
  expect(await row('gh')).toHaveTextContent('env RICE_GITHUB_TOKEN');
  // The error is the failing mark's reason, which wraps: a live forge error is one long URL, and on one
  // line it widened Config to 1233px at 390 (ticket 68).
  const gl = await row('gl');
  expect(within(gl).getAllByTitle('failing: 401 bad token')).toHaveLength(2);
  expect(gl).toHaveTextContent('401 bad token');
  expect(await row('gl')).toHaveTextContent('in vault');
  expect(await row('old')).toHaveTextContent('stale, last 3d ago');
  expect(await row('old')).toHaveTextContent('shared');
  expect(await row('new')).toHaveTextContent('not synced yet');
  expect(await row('none')).toHaveTextContent('not synced yet');
});

test('each forge identity shows a read-only budget line: what is left, when it resets, and why its sources wait', async () => {
  const identities = [
    { identity: 'installation:139399798', limit: 12500, remaining: 12000, reset: '2026-09-23T12:30:00Z', usedThisHour: 7, low: false },
    { identity: 'installation:164184857', limit: 5000, remaining: 200, reset: '2026-09-23T12:10:00Z', usedThisHour: 0, low: true },
    { identity: 'token:RICE_GITHUB_TOKEN', limit: 5000, remaining: 4000, backoffUntil: '2026-09-23T12:00:45Z', usedThisHour: 0, low: true },
    { identity: 'anonymous', limit: 0, remaining: -1, usedThisHour: 0, low: false },
  ];
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={async () => ({ ...(await health()), identities })} now={now} />);
  const list = await screen.findByRole('list', { name: 'Rate budgets' });
  const lines = within(list).getAllByRole('listitem').map((li) => li.textContent);
  expect(lines).toEqual([
    'installation:139399798 12000 of 12500 left, resets in 30m',
    'installation:164184857 200 of 5000 left, resets in 10m; low: its sources wait for the reset',
    'token:RICE_GITHUB_TOKEN 4000 of 5000 left; backed off for 45s',
    'anonymous not reported yet',
  ]);
});

test('no identity reported means no budget list', async () => {
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={health} now={now} />);
  await screen.findByRole('table', { name: 'Sources' });
  expect(screen.queryByRole('list', { name: 'Rate budgets' })).toBeNull();
});

test('adding a source sends the typed token once, clears it at once, and lists the saved entry by its vault reference', async () => {
  let answer: (v: unknown) => void = () => {};
  const add = vi.fn(() => new Promise<never>((res) => (answer = res as (v: unknown) => void)));
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={health} add={add} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  fireEvent.change(key(), { target: { value: 'k' } });
  fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'gl' } });
  fireEvent.change(within(form).getByLabelText('Kind'), { target: { value: 'gitlab' } });
  fireEvent.change(within(form).getByLabelText('Repository'), { target: { value: 'grp/proj' } });
  fireEvent.change(within(form).getByLabelText('Endpoint (optional)'), { target: { value: 'https://gl.example' } });
  const tokenField = within(form).getByLabelText(/^Token/);
  expect(tokenField).toHaveAttribute('type', 'password');
  fireEvent.change(tokenField, { target: { value: 'glpat-typed' } });
  fireEvent.click(within(form).getByRole('button', { name: 'Add source' }));
  expect(add).toHaveBeenCalledWith({ name: 'gl', kind: 'gitlab', repo: 'grp/proj', endpoint: 'https://gl.example' }, 'glpat-typed', 'k');
  expect(tokenField).toHaveValue('');
  answer({ name: 'gl', kind: 'gitlab', repo: 'grp/proj', token: 'bao://kv/rice/gl#token' });
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Added gl; its token is kept in the vault. It syncs on the next sync, no restart needed.'));
  const row = within(screen.getByRole('table', { name: 'Sources' })).getByRole('cell', { name: 'gl' }).closest('tr')!;
  expect(row).toHaveTextContent('in vault');
  expect(document.body.textContent).not.toContain('glpat-typed');
  expect(JSON.stringify(localStorage)).not.toContain('glpat-typed');
  expect(within(form).getByLabelText('Name')).toHaveValue('');
});

test('a refused add keeps the form but not the token; a duplicate name cannot be sent', async () => {
  const add = vi.fn(async () => {
    throw new Error('source add failed: A source with that name exists (taken)');
  });
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={health} add={add} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  fireEvent.change(key(), { target: { value: 'k' } });
  fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'gh' } });
  expect(within(form).getByRole('button', { name: 'Add source' })).toBeDisabled();
  fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'x' } });
  fireEvent.change(within(form).getByLabelText(/^Token/), { target: { value: 'secret-1' } });
  fireEvent.click(within(form).getByRole('button', { name: 'Add source' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('A source with that name exists (taken)'));
  expect(within(form).getByLabelText('Name')).toHaveValue('x');
  expect(within(form).getByLabelText(/^Token/)).toHaveValue('');
});

test('removing a source deletes it, its vault token and what it mirrored; a refusal keeps it', async () => {
  let refuse = true;
  const remove = vi.fn(async () => {
    if (refuse) throw new Error('source remove failed: The vault refused the token; nothing was saved (sealed)');
    return { secretDeleted: true, pruned: ['gh'] };
  });
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={health} remove={remove} />);
  const btn = await screen.findByRole('button', { name: 'Remove gh' });
  expect(btn).toBeDisabled();
  fireEvent.change(key(), { target: { value: 'k' } });
  fireEvent.click(btn);
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('(sealed)'));
  expect(screen.getByRole('table', { name: 'Sources' })).toBeInTheDocument();
  refuse = false;
  fireEvent.click(btn);
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Removed gh and its vault token; pruned what it mirrored (gh).'));
  expect(remove).toHaveBeenLastCalledWith('gh', 'k');
  expect(screen.getByText('No sources configured')).toBeInTheDocument();
});

test('a removal with nothing to prune and a health report that fails still read cleanly', async () => {
  const remove = vi.fn(async () => ({ secretDeleted: false, pruned: [] }));
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={async () => Promise.reject(new Error('x'))} remove={remove} />);
  fireEvent.change(await screen.findByLabelText('Admin key', { selector: 'input' }), { target: { value: 'k' } });
  expect(screen.getByRole('table', { name: 'Sources' })).toHaveTextContent('not synced yet');
  fireEvent.click(screen.getByRole('button', { name: 'Remove gh' }));
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/^Removed gh\.$/));
});

test('Add source lists an account\'s repositories to pick from; the pick fills the repository and the name', async () => {
  let refuse = true;
  const repos = vi.fn(async () => {
    if (refuse) throw new Error('repository listing failed: The admin key is missing or wrong (bad key)');
    return ['acme/app', 'acme/web'];
  });
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={health} repos={repos} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  const list = within(form).getByRole('button', { name: 'List repositories' });
  expect(list).toBeDisabled();
  fireEvent.change(key(), { target: { value: 'k' } });
  fireEvent.change(within(form).getByLabelText('Repository'), { target: { value: 'acme' } });
  fireEvent.change(within(form).getByLabelText(/^Token/), { target: { value: 'tkn' } });
  fireEvent.click(list);
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('(bad key)'));
  refuse = false;
  fireEvent.click(list);
  const pick = await within(form).findByRole('combobox', { name: 'Pick a repository' });
  expect(repos).toHaveBeenLastCalledWith({ kind: 'github', owner: 'acme', token: 'tkn' }, 'k');
  expect(within(pick).getAllByRole('option').map((o) => o.textContent)).toEqual(['2 repositories of acme', 'acme/app', 'acme/web']);
  fireEvent.change(pick, { target: { value: 'acme/web' } });
  expect(within(form).getByLabelText('Repository')).toHaveValue('acme/web');
  expect(within(form).getByLabelText('Name')).toHaveValue('web');
  expect(within(form).getByLabelText(/^Token/)).toHaveValue('tkn');
  fireEvent.change(within(form).getByLabelText('Kind'), { target: { value: 'vikunja' } });
  expect(within(form).queryByRole('combobox', { name: 'Pick a repository' })).toBeNull();
  expect(list).toBeDisabled();
});

test('Add source lists GitLab group projects through subgroups and picks the full namespace', async () => {
  const repos = vi.fn(async () => ['acme/platform/app', 'acme/platform/infra/db']);
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={health} repos={repos} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  fireEvent.change(key(), { target: { value: 'k' } });
  fireEvent.change(within(form).getByLabelText('Kind'), { target: { value: 'gitlab' } });
  fireEvent.change(within(form).getByLabelText('Repository'), { target: { value: 'acme/platform' } });
  fireEvent.change(within(form).getByLabelText(/^Token/), { target: { value: 'tkn' } });

  const list = within(form).getByRole('button', { name: 'List repositories' });
  expect(list).toBeEnabled();
  fireEvent.click(list);
  const pick = await within(form).findByRole('combobox', { name: 'Pick a repository' });
  expect(repos).toHaveBeenLastCalledWith({ kind: 'gitlab', owner: 'acme/platform', token: 'tkn' }, 'k');
  expect(within(pick).getAllByRole('option').map((o) => o.textContent)).toEqual([
    '2 repositories of acme/platform',
    'acme/platform/app',
    'acme/platform/infra/db',
  ]);
  fireEvent.change(pick, { target: { value: 'acme/platform/infra/db' } });
  expect(within(form).getByLabelText('Repository')).toHaveValue('acme/platform/infra/db');
  expect(within(form).getByLabelText('Name')).toHaveValue('db');
});

test('a GitHub repository response arriving after switching to GitLab is ignored', async () => {
  let finishGitHub: (repositories: string[]) => void = () => {};
  const repos = vi.fn(({ kind }: { kind: string }) =>
    kind === 'github'
      ? new Promise<string[]>((resolve) => (finishGitHub = resolve))
      : Promise.resolve(['acme/platform/gitlab']),
  );
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={health} repos={repos} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  fireEvent.change(key(), { target: { value: 'k' } });
  fireEvent.change(within(form).getByLabelText('Repository'), { target: { value: 'acme' } });
  fireEvent.change(within(form).getByLabelText(/^Token/), { target: { value: 'tkn' } });
  fireEvent.click(within(form).getByRole('button', { name: 'List repositories' }));
  expect(repos).toHaveBeenCalledWith({ kind: 'github', owner: 'acme', token: 'tkn' }, 'k');

  fireEvent.change(within(form).getByLabelText('Kind'), { target: { value: 'gitlab' } });
  await act(async () => {
    finishGitHub(['acme/github-only']);
  });

  expect(within(form).queryByRole('combobox', { name: 'Pick a repository' })).toBeNull();
  expect(within(form).queryByRole('option', { name: 'acme/github-only' })).toBeNull();
});

test.each(['gitea', 'forgejo'])('%s repository selection preserves the instance URL and saves repo selectors', async (kind) => {
  const repos = vi.fn(async () => ['acme/app', 'acme/web']);
  const add = vi.fn(async (source) => source);
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={health} repos={repos} add={add} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  fireEvent.change(key(), { target: { value: 'k' } });
  fireEvent.change(within(form).getByLabelText('Kind'), { target: { value: kind } });
  const instance = within(form).getByLabelText('Instance URL');
  const list = within(form).getByRole('button', { name: 'List repositories' });
  fireEvent.change(within(form).getByLabelText('Repository'), { target: { value: 'acme' } });
  expect(list).toBeDisabled();
  fireEvent.change(instance, { target: { value: 'https://forge.example/base' } });
  fireEvent.change(within(form).getByLabelText(/^Token/), { target: { value: 'tkn' } });
  fireEvent.click(list);
  const pick = await within(form).findByRole('combobox', { name: 'Pick a repository' });
  expect(repos).toHaveBeenCalledWith({ kind, owner: 'acme', endpoint: 'https://forge.example/base', token: 'tkn' }, 'k');
  fireEvent.change(pick, { target: { value: 'acme/web' } });
  expect(instance).toHaveValue('https://forge.example/base');
  expect(within(form).getByLabelText('Repository')).toHaveValue('acme/web');
  fireEvent.click(within(form).getByRole('button', { name: 'Add source' }));
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'web', kind, repo: 'https://forge.example/base', repos: ['acme/web'] }, 'tkn', 'k'));
  expect(within(form).getByLabelText(/^Token/)).toHaveValue('');
});

test.each(['gitea', 'forgejo'])('%s picker discards stale results after changing instance or owner', async (kind) => {
  let finish: (repos: string[]) => void = () => {};
  const repos = vi.fn(() => new Promise<string[]>((resolve) => (finish = resolve)));
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={health} repos={repos} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  fireEvent.change(key(), { target: { value: 'k' } });
  fireEvent.change(within(form).getByLabelText(/^Token/), { target: { value: 'tkn' } });
  fireEvent.change(within(form).getByLabelText('Kind'), { target: { value: kind } });
  const instance = within(form).getByLabelText('Instance URL');
  const owner = within(form).getByLabelText('Repository');
  const list = within(form).getByRole('button', { name: 'List repositories' });
  fireEvent.change(instance, { target: { value: 'https://one.example' } });
  fireEvent.change(owner, { target: { value: 'acme' } });
  fireEvent.click(list);
  fireEvent.change(instance, { target: { value: 'https://two.example' } });
  fireEvent.change(instance, { target: { value: 'https://one.example' } });
  await act(async () => finish(['acme/old-instance']));
  expect(within(form).queryByRole('combobox', { name: 'Pick a repository' })).toBeNull();

  fireEvent.click(list);
  await act(async () => finish(['acme/app']));
  expect(within(form).getByRole('combobox', { name: 'Pick a repository' })).toBeInTheDocument();
  fireEvent.change(owner, { target: { value: 'other' } });
  expect(within(form).queryByRole('combobox', { name: 'Pick a repository' })).toBeNull();
  fireEvent.change(owner, { target: { value: 'acme/*' } });
  expect(within(form).queryByRole('combobox', { name: 'Pick a repository' })).toBeNull();
});

test.each(['gitea', 'forgejo'])('%s accepts an account selector without storing typed secrets in its source', async (kind) => {
  const add = vi.fn(async (source) => source);
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={health} add={add} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  fireEvent.change(key(), { target: { value: 'k' } });
  fireEvent.change(within(form).getByLabelText('Kind'), { target: { value: kind } });
  fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'acme' } });
  fireEvent.change(within(form).getByLabelText('Instance URL'), { target: { value: 'https://forge.example' } });
  fireEvent.change(within(form).getByLabelText('Repository'), { target: { value: 'acme/*' } });
  fireEvent.change(within(form).getByLabelText(/^Token/), { target: { value: 'tkn' } });
  fireEvent.click(within(form).getByRole('button', { name: 'Add source' }));
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'acme', kind, repo: 'https://forge.example', repos: ['acme/*'] }, 'tkn', 'k'));
  expect(within(form).getByLabelText(/^Token/)).toHaveValue('');
});

test.each([
  ['forge token', 'replacement'], ['forge token', ''], ['admin key', 'replacement'], ['admin key', ''],
])('picker ignores pending success and failure after changing %s to %j', async (credential, value) => {
  let finish: (repos: string[]) => void = () => {};
  let refuse: (error: Error) => void = () => {};
  const repos = vi.fn(() => new Promise<string[]>((resolve, reject) => { finish = resolve; refuse = reject; }));
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={health} repos={repos} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  const forgeToken = within(form).getByLabelText(/^Token/);
  fireEvent.change(key(), { target: { value: 'k' } });
  fireEvent.change(forgeToken, { target: { value: 'tkn' } });
  fireEvent.change(within(form).getByLabelText('Repository'), { target: { value: 'acme' } });
  const field = credential === 'admin key' ? key() : forgeToken;
  const original = credential === 'admin key' ? 'k' : 'tkn';
  const list = within(form).getByRole('button', { name: 'List repositories' });
  fireEvent.click(list);
  fireEvent.change(field, { target: { value } });
  await act(async () => finish(['acme/previous-credentials']));
  expect(within(form).queryByRole('combobox', { name: 'Pick a repository' })).toBeNull();

  fireEvent.change(field, { target: { value: original } });
  fireEvent.click(list);
  fireEvent.change(field, { target: { value } });
  await act(async () => refuse(new Error('previous credentials failed')));
  expect(screen.queryByRole('alert')).toBeNull();

  fireEvent.change(field, { target: { value: original } });
  fireEvent.click(list);
  await act(async () => finish(['acme/current']));
  expect(within(form).getByRole('combobox', { name: 'Pick a repository' })).toBeInTheDocument();
  fireEvent.change(field, { target: { value } });
  expect(within(form).queryByRole('combobox', { name: 'Pick a repository' })).toBeNull();
});

test.each(['gitea', 'forgejo'])('%s explains anonymous sync and requires a typed token only for listing', async (kind) => {
  const add = vi.fn(async (source) => source);
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={health} add={add} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  fireEvent.change(key(), { target: { value: 'k' } });
  fireEvent.change(within(form).getByLabelText('Kind'), { target: { value: kind } });
  fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'public' } });
  fireEvent.change(within(form).getByLabelText('Instance URL'), { target: { value: 'https://forge.example' } });
  fireEvent.change(within(form).getByLabelText('Repository'), { target: { value: 'acme/public' } });
  expect(within(form).getByText(/Empty syncs public repositories anonymously; listing requires a token/)).toBeInTheDocument();
  expect(within(form).queryByText(/Empty uses the shared forge token/)).toBeNull();
  expect(within(form).getByRole('button', { name: 'List repositories' })).toBeDisabled();
  fireEvent.click(within(form).getByRole('button', { name: 'Add source' }));
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'public', kind, repo: 'https://forge.example', repos: ['acme/public'] }, '', 'k'));
});

// A source's own label convention sets its items' priority (sources[].priorityLabels): the live GitHub
// repos label needs-triage and bug, never P0-P3 (ticket 68, J3).
test('Add source sends the priority labels typed as label=P pairs', async () => {
  const add = vi.fn(async () => ({ name: 'gh2', kind: 'github', repo: 'acme/web' }));
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={health} add={add} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  fireEvent.change(key(), { target: { value: 'k' } });
  fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'gh2' } });
  fireEvent.change(within(form).getByLabelText('Repository'), { target: { value: 'acme/web' } });
  fireEvent.change(within(form).getByLabelText(/^Priority labels/), { target: { value: ' bug = P1, needs-triage=P3 ,' } });
  fireEvent.click(within(form).getByRole('button', { name: 'Add source' }));
  expect(add).toHaveBeenCalledWith({ name: 'gh2', kind: 'github', repo: 'acme/web', priorityLabels: { bug: 'P1', 'needs-triage': 'P3' } }, '', 'k');
  await screen.findByRole('status');
});

test('Add source configures an npm registry and names its token env without storing a token value', async () => {
  const add = vi.fn(async () => ({ name: 'gh2', kind: 'github', repo: 'acme/web' }));
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={health} add={add} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  fireEvent.change(key(), { target: { value: 'k' } });
  fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'gh2' } });
  fireEvent.change(within(form).getByLabelText('Repository'), { target: { value: 'acme/web' } });
  fireEvent.change(within(form).getByLabelText('npm registry endpoint'), { target: { value: 'https://registry.example/npm' } });
  fireEvent.change(within(form).getByLabelText('npm registry token env'), { target: { value: 'RICE_SOURCE_GH2_NPM_REGISTRY_TOKEN' } });
  fireEvent.change(within(form).getByLabelText('npm registry requests per day'), { target: { value: '250' } });
  fireEvent.click(within(form).getByRole('button', { name: 'Add source' }));
  expect(add).toHaveBeenCalledWith({
    name: 'gh2', kind: 'github', repo: 'acme/web',
    npmRegistry: { endpoint: 'https://registry.example/npm', tokenEnv: 'RICE_SOURCE_GH2_NPM_REGISTRY_TOKEN', requestsPerDay: 250 },
  }, '', 'k');
  await screen.findByRole('status');
});

// Release bodies are kept as forge release notes by default (sources[].releaseNotes, ADR-0029):
// the box starts checked and sends nothing; unchecked, the source is added with releaseNotes false.
test.each([
  ['github', true], ['github', false], ['gitlab', true], ['gitlab', false],
] as const)('Add %s source keeps release bodies: %s', async (kind, keepNotes) => {
  const add = vi.fn(async () => ({ name: 'gh2', kind, repo: 'acme/web' }));
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={health} add={add} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  fireEvent.change(within(form).getByLabelText('Kind'), { target: { value: kind } });
  fireEvent.change(key(), { target: { value: 'k' } });
  fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'gh2' } });
  fireEvent.change(within(form).getByLabelText('Repository'), { target: { value: 'acme/web' } });
  const box = within(form).getByRole('checkbox', { name: /release bodies as notes/i });
  expect(box).toBeChecked();
  if (!keepNotes) fireEvent.click(box);
  fireEvent.click(within(form).getByRole('button', { name: 'Add source' }));
  expect(add).toHaveBeenCalledWith({ name: 'gh2', kind, repo: 'acme/web', ...(!keepNotes && { releaseNotes: false }) }, '', 'k');
  await screen.findByRole('status');
  fireEvent.change(within(form).getByLabelText('Kind'), { target: { value: 'vikunja' } });
  expect(within(form).queryByRole('checkbox', { name: /release bodies as notes/i })).toBeNull();
});

// With none declared the Workspaces table shows the per-owner defaults, which cannot be removed; the
// first declared one is saved alone (the workspaces key, whole) and replaces them; removing a declared
// one saves the list without it.
test('workspaces show the defaults until one is declared, then add and remove save the list whole', async () => {
  const save = vi.fn(async () => settings);
  render(<Config load={async () => settings} loadDeps={async () => []} save={save} />);
  const table = await screen.findByRole('table', { name: 'Workspaces' });
  expect(table).toHaveTextContent('acmegithub:acme/*');
  expect(within(table).getByText('default')).toBeInTheDocument();
  fireEvent.change(key(), { target: { value: 'k' } });
  const form = screen.getByRole('form', { name: 'Add workspace' });
  const add = within(form).getByRole('button', { name: 'Add workspace' });
  fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'curaos' } });
  expect(add).toBeDisabled(); // a workspace names its members
  fireEvent.change(within(form).getByLabelText(/Superproject/), { target: { value: 'Cura-OS/curaos' } });
  fireEvent.change(within(form).getByLabelText(/Repositories/), { target: { value: 'Cura-OS/*, moabualruz/dotfiles' } });
  fireEvent.change(within(form).getByLabelText(/Tenant/), { target: { value: 'tenant:acme' } });
  fireEvent.click(add);
  const curaos = { name: 'curaos', repos: ['Cura-OS/*', 'moabualruz/dotfiles'], superproject: 'Cura-OS/curaos', tenant: 'tenant:acme' };
  await waitFor(() => expect(save).toHaveBeenCalledWith({ workspaces: [curaos] }, 'k'));
  expect(await screen.findByRole('status')).toHaveTextContent('Added workspace curaos');
  const row = within(screen.getByRole('table', { name: 'Workspaces' })).getByRole('cell', { name: 'curaos' }).closest('tr')!;
  expect(row).toHaveTextContent('Cura-OS/curaos and its submodules');
  fireEvent.click(within(row).getByRole('button', { name: 'Remove workspace curaos' }));
  await waitFor(() => expect(save).toHaveBeenLastCalledWith({ workspaces: [] }, 'k'));
});
