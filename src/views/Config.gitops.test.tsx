import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { Config } from './Config';
import type { Settings, SourceInfo } from '../lib/api';

const settings: Settings = { mode: 'solo', isolation: 'shared', addr: ':8080', storePath: 'fixture.db', sources: [], slos: [], views: [], workspaces: [], defaultWorkspaces: [] };
const load = async () => settings;
const empty = async () => [];
const health = async () => ({ sources: [] });
const fill = (f: ReturnType<typeof within>, label: string, value: string) => fireEvent.change(f.getByLabelText(label), { target: { value } });

async function formFor(kind: string, add = vi.fn(async (source: SourceInfo) => source)) {
  render(<Config load={load} loadDeps={empty} loadHealth={health} add={add} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  const f = within(form);
  fireEvent.change(screen.getByLabelText('Admin key', { selector: 'input' }), { target: { value: 'fixture-admin' } });
  fill(f, 'Kind', kind); fill(f, 'Name', 'workloads');
  if (kind === 'declarative') {
    fill(f, 'Endpoint', 'https://ops.example/One/workloads');
    fill(f, 'Item kind', 'Deployment');
    fill(f, 'ID field', 'metadata.name');
  } else fill(f, 'Instance URL', 'https://ops.example/One');
  return { form, f, add };
}

test.each(['kubernetes', 'argocd', 'flux'])('%s onboarding preserves the base prefix and omits default health policies and irrelevant options', async (kind) => {
  const { form, f, add } = await formFor(kind);
  expect(f.queryByLabelText(/Scope node/)).toBeNull();
  expect(f.queryByLabelText(/Priority labels/)).toBeNull();
  expect(f.queryByRole('button', { name: 'List repositories' })).toBeNull();
  expect(f.queryByLabelText('Endpoint')).toBeNull();
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'workloads', kind, repo: 'https://ops.example/One' }, '', 'fixture-admin'));
});

test.each(['kubernetes', 'argocd', 'flux'])('%s sends exact configurable mapped health and outbound options with a one-request token', async (kind) => {
  const { form, f, add } = await formFor(kind);
  const raw = kind === 'argocd' ? 'Healthy=green, Degraded=red' : 'True=green, False=red';
  fill(f, 'Status mapping (optional)', raw);
  fill(f, 'Healthy statuses (optional)', '["green"]');
  fill(f, 'Unhealthy statuses (optional)', '["red"]');
  fill(f, 'Request timeout seconds (optional)', '30');
  fill(f, 'Response byte limit (optional)', '4096');
  fill(f, 'Allowed hosts (optional)', 'ops.example, pages.example');
  fireEvent.change(f.getByLabelText(/^Token/), { target: { value: 'fixture-token' } });
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'workloads', kind, repo: 'https://ops.example/One', statusMap: kind === 'argocd' ? { Healthy: 'green', Degraded: 'red' } : { True: 'green', False: 'red' }, healthy: ['green'], unhealthy: ['red'], timeout: 30_000_000_000, maxBytes: 4096, allowedHosts: ['ops.example', 'pages.example'] }, 'fixture-token', 'fixture-admin'));
  expect(f.getByLabelText(/^Token/)).toHaveValue('');
});

test('declarative onboarding sends the actual complete config-only Deployment mapping', async () => {
  const { form, f, add } = await formFor('declarative');
  fill(f, 'Items path (optional)', 'payload.items');
  fill(f, 'Title field (optional)', 'metadata.title');
  fill(f, 'Status field (optional)', 'status.health');
  fill(f, 'Status mapping (optional)', 'ready=green, broken=red');
  fill(f, 'Healthy statuses (optional)', '["green"]');
  fill(f, 'Unhealthy statuses (optional)', '["red"]');
  expect(f.queryByLabelText('Repository')).toBeNull();
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'workloads', kind: 'declarative', repo: '', endpoint: 'https://ops.example/One/workloads', itemsPath: 'payload.items', itemKind: 'Deployment', idField: 'metadata.name', titleField: 'metadata.title', statusField: 'status.health', statusMap: { ready: 'green', broken: 'red' }, healthy: ['green'], unhealthy: ['red'] }, '', 'fixture-admin'));
});

test('declarative non-Deployment mappings need no invented health policy', async () => {
  const { form, f, add } = await formFor('declarative');
  fill(f, 'Item kind', 'Issue');
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'workloads', kind: 'declarative', repo: '', endpoint: 'https://ops.example/One/workloads', itemKind: 'Issue', idField: 'metadata.name' }, '', 'fixture-admin'));
});

test('explicit empty health arrays are preserved and do not become omitted defaults', async () => {
  const { form, f, add } = await formFor('flux');
  fill(f, 'Healthy statuses (optional)', '[]');
  fill(f, 'Unhealthy statuses (optional)', '[]');
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'workloads', kind: 'flux', repo: 'https://ops.example/One', healthy: [], unhealthy: [] }, '', 'fixture-admin'));
});

test.each([
  ['Healthy statuses (optional)', 'green', /JSON/i],
  ['Healthy statuses (optional)', '["green","green"]', /distinct|duplicate/i],
  ['Healthy statuses (optional)', '[""]', /nonempty/i],
  ['Healthy statuses (optional)', '[" green"]', /whitespace/i],
  ['Healthy statuses (optional)', '["green\\u0001"]', /control/i],
  ['Healthy statuses (optional)', '[1]', /string/i],
  ['Unhealthy statuses (optional)', '["red","red"]', /distinct|duplicate/i],
  ['Unhealthy statuses (optional)', '[" red"]', /whitespace/i],
  ['Healthy statuses (optional)', '[]', /healthy/i],
  ['Status mapping (optional)', 'True', /raw=mapped/i],
  ['Status mapping (optional)', 'True=green, True=blue', /duplicate/i],
  ['Status mapping (optional)', 'True=', /nonempty/i],
  ['Request timeout seconds (optional)', '-1', /integer/i],
  ['Request timeout seconds (optional)', '1.5', /integer/i],
  ['Response byte limit (optional)', '9007199254740992', /integer/i],
  ['Request timeout seconds (optional)', '9007200', /integer/i],
  ['Allowed hosts (optional)', 'ops.example, ops.example', /duplicate/i],
  ['Allowed hosts (optional)', 'ops.example:443', /host/i],
])('GitOps refuses malformed %s=%s before writing', async (label, value, message) => {
  const { form, f, add } = await formFor('kubernetes');
  fill(f, label, value);
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(add).not.toHaveBeenCalled();
});

test.each(['kubernetes', 'argocd', 'flux'])('%s keeps inferred positive health omitted when the known raw positive is mapped', async (kind) => {
  const { form, f, add } = await formFor(kind);
  const positive = kind === 'argocd' ? 'Healthy' : 'True';
  fill(f, 'Status mapping (optional)', `${positive}=green`);
  fill(f, 'Unhealthy statuses (optional)', '["red"]');
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'workloads', kind, repo: 'https://ops.example/One', statusMap: { [positive]: 'green' }, unhealthy: ['red'] }, '', 'fixture-admin'));
});

test('outbound zero defaults and IPv4/IPv6 hosts use the exact wire shape', async () => {
  const { form, f, add } = await formFor('flux');
  fill(f, 'Request timeout seconds (optional)', '0');
  fill(f, 'Response byte limit (optional)', '0');
  fill(f, 'Allowed hosts (optional)', '127.0.0.1, ::1');
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'workloads', kind: 'flux', repo: 'https://ops.example/One', timeout: 0, maxBytes: 0, allowedHosts: ['127.0.0.1', '::1'] }, '', 'fixture-admin'));
});

test.each(['kubernetes', 'flux'])('%s byte limit help describes both response and complete-list caps without adding fields', async (kind) => {
  const { form, f, add } = await formFor(kind);
  const input = f.getByLabelText('Response byte limit (optional)');
  const label = input.closest('label');
  expect(label).toHaveTextContent('Maximum bytes per response and across all selected paged lists; empty or 0 keeps the 16 MiB default.');
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'workloads', kind, repo: 'https://ops.example/One' }, '', 'fixture-admin'));
});

test.each(['argocd', 'declarative'])('%s byte limit help retains the per-response policy', async (kind) => {
  const { f } = await formFor(kind);
  const label = f.getByLabelText('Response byte limit (optional)').closest('label');
  expect(label).toHaveTextContent('Maximum bytes per response; empty or 0 keeps the 16 MiB default.');
  expect(label).not.toHaveTextContent('complete paged list');
});

test.each(['kubernetes', 'argocd', 'flux'])('%s accepts an HTTP base prefix without rewriting it', async (kind) => {
  const { form, f, add } = await formFor(kind);
  fill(f, 'Instance URL', 'http://ops.example/One');
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'workloads', kind, repo: 'http://ops.example/One' }, '', 'fixture-admin'));
});

test('declarative JSON endpoint query and prefix remain exact while health fields for another item kind are omitted', async () => {
  const { form, f, add } = await formFor('declarative');
  fill(f, 'Healthy statuses (optional)', '["green"]');
  fill(f, 'Unhealthy statuses (optional)', '["red"]');
  fill(f, 'Item kind', 'Issue');
  fill(f, 'Endpoint', 'https://ops.example/One/items?limit=20');
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'workloads', kind: 'declarative', repo: '', endpoint: 'https://ops.example/One/items?limit=20', itemKind: 'Issue', idField: 'metadata.name' }, '', 'fixture-admin'));
});

test('missing declarative identity fields are refused before a token can be sent', async () => {
  const { form, f, add } = await formFor('declarative');
  fill(f, 'ID field', '');
  fireEvent.change(f.getByLabelText(/^Token/), { target: { value: 'fixture-token' } });
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/ID field/i);
  expect(add).not.toHaveBeenCalled();
  expect(f.getByLabelText(/^Token/)).toHaveValue('fixture-token');
});

test('mapped positive and negative overlap is refused, including the inferred preset positive', async () => {
  const { form, f, add } = await formFor('argocd');
  fill(f, 'Healthy statuses (optional)', '["red"]');
  fill(f, 'Unhealthy statuses (optional)', '["red"]');
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/overlap/i);
  expect(add).not.toHaveBeenCalled();
  fill(f, 'Healthy statuses (optional)', '');
  fill(f, 'Status mapping (optional)', 'Healthy=red');
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/overlap/i);
  expect(add).not.toHaveBeenCalled();
});

test('generic Deployment failure policy requires a positive list and a status field', async () => {
  const { form, f, add } = await formFor('declarative');
  fill(f, 'Unhealthy statuses (optional)', '["red"]');
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/healthy/i);
  expect(add).not.toHaveBeenCalled();
  fill(f, 'Healthy statuses (optional)', '["green"]');
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/status field/i);
  expect(add).not.toHaveBeenCalled();
  fill(f, 'Status field (optional)', 'health');
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledTimes(1));
});

test.each(['?selector=workloads', '?'])('generic Deployment with deploy failures refuses endpoint query %s before sending its token', async (query) => {
  const { form, f, add } = await formFor('declarative');
  fill(f, 'Endpoint', `https://ops.example/One/workloads${query}`);
  fill(f, 'Status field (optional)', 'status.health');
  fill(f, 'Healthy statuses (optional)', '["green"]');
  fill(f, 'Unhealthy statuses (optional)', '["red"]');
  fireEvent.change(f.getByLabelText(/^Token/), { target: { value: 'fixture-token' } });
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/endpoint.*query/i);
  expect(add).not.toHaveBeenCalled();
  expect(f.getByLabelText(/^Token/)).toHaveValue('fixture-token');
});

test.each(['?selector=workloads', '?'])('generic display-only Deployment preserves endpoint query %s', async (query) => {
  const { form, f, add } = await formFor('declarative');
  const endpoint = `https://ops.example/One/workloads${query}`;
  fill(f, 'Endpoint', endpoint);
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'workloads', kind: 'declarative', repo: '', endpoint, itemKind: 'Deployment', idField: 'metadata.name' }, '', 'fixture-admin'));
});

test.each(['?selector=workloads', '?'])('explicit disabled Deployment failure policy preserves endpoint query %s', async (query) => {
  const { form, f, add } = await formFor('declarative');
  const endpoint = `https://ops.example/One/workloads${query}`;
  fill(f, 'Endpoint', endpoint);
  fill(f, 'Unhealthy statuses (optional)', '[]');
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'workloads', kind: 'declarative', repo: '', endpoint, itemKind: 'Deployment', idField: 'metadata.name', unhealthy: [] }, '', 'fixture-admin'));
});

test.each(['https://ops.example/One?x=1', 'https://ops.example/One#fragment', 'https://@ops.example/One', 'https://ops.example\\One', 'https://ops.example/One/../Two', 'https://ops.example/One/%2e%2e/Two', 'relative/One', 'https://ops.example/One\u0001'])('GitOps refuses an unclean instance URL %s', async (url) => {
  const { form, f, add } = await formFor('flux');
  fill(f, 'Instance URL', url); fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/URL/i);
  expect(add).not.toHaveBeenCalled();
});

test('kind changes drop declarative health, mapping and outbound options before a forge add', async () => {
  const { form, f, add } = await formFor('declarative');
  fill(f, 'Status mapping (optional)', 'ready=green');
  fill(f, 'Healthy statuses (optional)', '["green"]');
  fill(f, 'Response byte limit (optional)', '1000');
  fill(f, 'Kind', 'github'); fill(f, 'Repository', 'acme/app');
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'workloads', kind: 'github', repo: 'acme/app' }, '', 'fixture-admin'));
});

test('a GitOps refused write clears the token and keeps the editable mapping', async () => {
  const add = vi.fn(async (_source: SourceInfo) => { throw new Error('fixture refused'); });
  const { form, f } = await formFor('flux', add);
  fill(f, 'Status mapping (optional)', 'True=green');
  fireEvent.change(f.getByLabelText(/^Token/), { target: { value: 'fixture-token' } });
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent('fixture refused');
  expect(f.getByLabelText(/^Token/)).toHaveValue('');
  expect(f.getByLabelText('Status mapping (optional)')).toHaveValue('True=green');
});

test('pending GitOps add remains serialized and preserves edits made after submit', async () => {
  let release!: (value: SourceInfo) => void;
  const add = vi.fn((_source: SourceInfo) => new Promise<SourceInfo>((resolve) => { release = resolve; }));
  const { form, f } = await formFor('kubernetes', add);
  fireEvent.submit(form); fireEvent.submit(form);
  expect(add).toHaveBeenCalledTimes(1);
  fill(f, 'Name', 'later-name'); fill(f, 'Status mapping (optional)', 'True=green');
  await act(async () => release({ name: 'workloads', kind: 'kubernetes', repo: 'https://ops.example/One' }));
  expect(f.getByLabelText('Name')).toHaveValue('later-name');
  expect(f.getByLabelText('Status mapping (optional)')).toHaveValue('True=green');
});
