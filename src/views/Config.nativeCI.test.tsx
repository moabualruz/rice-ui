import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { Config } from './Config';
import type { Settings, SourceInfo } from '../lib/api';

const settings: Settings = { mode: 'solo', isolation: 'shared', addr: ':8080', storePath: 'test.db', sources: [], slos: [], views: [], workspaces: [], defaultWorkspaces: [] };
async function formFor(kind: string, add = vi.fn(async (source: SourceInfo) => source)) {
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={async () => ({ sources: [] })} add={add} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  const f = within(form);
  fireEvent.change(screen.getByLabelText('Admin key', { selector: 'input' }), { target: { value: 'fixture-admin' } });
  fireEvent.change(f.getByLabelText('Kind'), { target: { value: kind } });
  fireEvent.change(f.getByLabelText('Name'), { target: { value: 'native-ci' } });
  fireEvent.change(f.getByLabelText('Instance URL'), { target: { value: 'https://ci.example/context' } });
  fireEvent.change(f.getByLabelText(/^Token/), { target: { value: 'fixture-token' } });
  return { form, f, add };
}
const fill = (f: ReturnType<typeof within>, label: string, value: string) => fireEvent.change(f.getByLabelText(new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)), { target: { value } });

test('Jenkins core form sends typed options and omits unrelated forge fields', async () => {
  const { f, form, add } = await formFor('jenkins');
  fill(f, 'Jenkins username', 'reader');
  fill(f, 'Exact Jenkins leaf job', 'folder/Build app');
  expect(f.getByLabelText('Jenkins profile')).toHaveValue('core');
  expect(f.queryByLabelText('Pipeline stage child limit')).toBeNull();
  expect(f.queryByLabelText(/^Priority labels/)).toBeNull();
  expect(f.queryByLabelText(/^Endpoint/)).toBeNull();
  expect(f.queryByLabelText(/Release bodies/)).toBeNull();
  fill(f, 'Bound Repository node ID (optional)', 'forge:repo');
  fill(f, 'Branch (optional)', 'main');
  fill(f, 'Scope node ID (optional)', 'workspace:ci');
  fill(f, 'Jenkins history page limit (optional)', '200');
  fireEvent.click(f.getByRole('button', { name: 'Add runner binding' }));
  fill(f, 'Jenkins execution node 1', 'worker-1');
  fill(f, 'Runner node ID 1', 'runner:worker-1');
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'native-ci', kind: 'jenkins', repo: 'https://ci.example/context', scope: 'workspace:ci', jenkins: { username: 'reader', job: 'folder/Build app', profile: 'core', repository: 'forge:repo', branch: 'main', maxPages: 200, runners: { 'worker-1': 'runner:worker-1' } } }, 'fixture-token', 'fixture-admin'));
  expect(f.getByLabelText(/^Token/)).toHaveValue('');
});

test('Jenkins pipeline requires a bounded stage cap and excludes it when switched back to core', async () => {
  const { f, form, add } = await formFor('jenkins');
  fill(f, 'Jenkins username', 'reader');
  fill(f, 'Exact Jenkins leaf job', 'build');
  fill(f, 'Jenkins profile', 'pipeline');
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/stage child limit.*1.*100/i);
  expect(add).not.toHaveBeenCalled();
  for (const invalid of ['0', '101', '1.5', '1e2']) {
    fill(f, 'Pipeline stage child limit', invalid);
    fireEvent.submit(form);
    expect(add).not.toHaveBeenCalled();
  }
  fill(f, 'Pipeline stage child limit', '50');
  fill(f, 'Jenkins profile', 'core');
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith(expect.objectContaining({ jenkins: { username: 'reader', job: 'build', profile: 'core' } }), 'fixture-token', 'fixture-admin'));
});

test('Jenkins pipeline sends the selected stage cap', async () => {
  const { f, form, add } = await formFor('jenkins');
  fill(f, 'Jenkins username', 'reader');
  fill(f, 'Exact Jenkins leaf job', 'folder/build');
  fill(f, 'Jenkins profile', 'pipeline');
  fill(f, 'Pipeline stage child limit', '100');
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'native-ci', kind: 'jenkins', repo: 'https://ci.example/context', jenkins: { username: 'reader', job: 'folder/build', profile: 'pipeline', stageChildLimit: 100 } }, 'fixture-token', 'fixture-admin'));
});

test('Woodpecker sends repeatable exact repository and string agent bindings', async () => {
  const { f, form, add } = await formFor('woodpecker');
  fill(f, 'Scope node ID (optional)', 'workspace:ci');
  for (const [index, id, fullName, node] of [[1, '41', 'acme/app', 'forge:app'], [2, '42', 'acme/web', 'forge:web']] as const) {
    fireEvent.click(f.getByRole('button', { name: 'Add repository binding' }));
    fill(f, `Woodpecker repository ID ${index}`, id);
    fill(f, `Repository full name ${index}`, fullName);
    fill(f, `Repository node ID ${index} (optional)`, node);
  }
  fireEvent.click(f.getByRole('button', { name: 'Add runner binding' }));
  fill(f, 'Woodpecker agent ID 1', '9223372036854775807');
  fill(f, 'Runner node ID 1', 'runner:agent');
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'native-ci', kind: 'woodpecker', repo: 'https://ci.example/context', scope: 'workspace:ci', woodpecker: { repositories: [{ id: 41, fullName: 'acme/app', nodeID: 'forge:app' }, { id: 42, fullName: 'acme/web', nodeID: 'forge:web' }], runners: { '9223372036854775807': 'runner:agent' } } }, 'fixture-token', 'fixture-admin'));
  expect(f.getByLabelText(/^Token/)).toHaveValue('');
});

test.each(['01', '0', '-1', '1.5', '1e2', '9007199254740992'])('Woodpecker visibly refuses unsafe or noncanonical repository ID %s', async (id) => {
  const { f, form, add } = await formFor('woodpecker');
  fireEvent.click(f.getByRole('button', { name: 'Add repository binding' }));
  fill(f, 'Woodpecker repository ID 1', id);
  fill(f, 'Repository full name 1', 'acme/app');
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/repository ID.*positive.*safe integer/i);
  expect(add).not.toHaveBeenCalled();
  expect(f.getByLabelText(/^Token/)).toHaveValue('fixture-token');
});

test('Woodpecker refuses duplicate bindings and permits removing a draft row', async () => {
  const { f, form, add } = await formFor('woodpecker');
  for (const i of [1, 2]) {
    fireEvent.click(f.getByRole('button', { name: 'Add repository binding' }));
    fill(f, `Woodpecker repository ID ${i}`, '41');
    fill(f, `Repository full name ${i}`, 'acme/app');
  }
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/duplicate.*repository/i);
  expect(add).not.toHaveBeenCalled();
  fireEvent.click(f.getByRole('button', { name: 'Remove repository binding 2' }));
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith(expect.objectContaining({ woodpecker: { repositories: [{ id: 41, fullName: 'acme/app' }] } }), 'fixture-token', 'fixture-admin'));
});

test.each(['01', '0', '9223372036854775808'])('Woodpecker refuses noncanonical or overflowing agent ID %s', async (id) => {
  const { f, form, add } = await formFor('woodpecker');
  fireEvent.click(f.getByRole('button', { name: 'Add runner binding' }));
  fill(f, 'Woodpecker agent ID 1', id);
  fill(f, 'Runner node ID 1', 'runner:agent');
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/agent ID.*positive.*int64/i);
  expect(add).not.toHaveBeenCalled();
});

test.each(['jenkins', 'woodpecker'])('%s clears the one-request token on server refusal', async (kind) => {
  const add = vi.fn(async (_source: SourceInfo) => { throw new Error('fixture refused'); });
  const { f, form } = await formFor(kind, add);
  if (kind === 'jenkins') { fill(f, 'Jenkins username', 'reader'); fill(f, 'Exact Jenkins leaf job', 'build'); }
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent('fixture refused');
  expect(f.getByLabelText(/^Token/)).toHaveValue('');
  expect(add).toHaveBeenCalledTimes(1);
});

test.each([
  ['Jenkins username', '', /username/], ['Jenkins username', 'bad:reader', /username/],
  ['Exact Jenkins leaf job', '', /leaf job/], ['Exact Jenkins leaf job', 'folder//build', /leaf job/],
  ['Exact Jenkins leaf job', 'folder/../build', /leaf job/], ['Branch (optional)', 'main', /bound Repository/],
  ['Scope node ID (optional)', 'workspace:ci', /bound Repository/], ['Jenkins history page limit (optional)', '10001', /page limit/],
  ['Jenkins history page limit (optional)', '1.2', /page limit/], ['Instance URL', 'https://ci.example?x=1', /Instance URL/],
  ['Instance URL', 'https://ci.example/context/../other', /Instance URL/], ['Instance URL', 'file:///ci', /Instance URL/],
  ['Instance URL', 'https://ci.example/context/%2e%2e/other', /Instance URL/],
  ['Token (required)', '', /own token/],
] as const)('Jenkins refuses malformed %s=%j before requesting', async (label, value, message) => {
  const { f, form, add } = await formFor('jenkins');
  fill(f, 'Jenkins username', 'reader'); fill(f, 'Exact Jenkins leaf job', 'build');
  fill(f, label, value);
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(message);
  expect(add).not.toHaveBeenCalled();
});

test.each(['jenkins', 'woodpecker'])('%s visibly refuses incomplete and duplicate runner bindings', async (kind) => {
  const { f, form, add } = await formFor(kind);
  if (kind === 'jenkins') { fill(f, 'Jenkins username', 'reader'); fill(f, 'Exact Jenkins leaf job', 'build'); }
  const label = kind === 'jenkins' ? 'Jenkins execution node' : 'Woodpecker agent ID';
  fireEvent.click(f.getByRole('button', { name: 'Add runner binding' }));
  fill(f, `${label} 1`, kind === 'jenkins' ? '__proto__' : '1');
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/Runner node ID 1/);
  expect(add).not.toHaveBeenCalled();
  fill(f, 'Runner node ID 1', 'runner:first');
  fireEvent.click(f.getByRole('button', { name: 'Add runner binding' }));
  fill(f, `${label} 2`, kind === 'jenkins' ? '__proto__' : '1'); fill(f, 'Runner node ID 2', 'runner:second');
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/Duplicate runner binding/);
  expect(add).not.toHaveBeenCalled();
  fireEvent.click(f.getByRole('button', { name: 'Remove runner binding 2' }));
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledTimes(1));
  const binding = add.mock.calls[0][0][kind === 'jenkins' ? 'jenkins' : 'woodpecker']?.runners;
  expect(JSON.parse(JSON.stringify(binding))).toEqual({ [kind === 'jenkins' ? '__proto__' : '1']: 'runner:first' });
});

test('Woodpecker requires complete scoped graph bindings and accepts the maximum safe repository ID', async () => {
  const { f, form, add } = await formFor('woodpecker');
  fill(f, 'Scope node ID (optional)', 'workspace:ci');
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/explicit bound repositories/);
  fireEvent.click(f.getByRole('button', { name: 'Add repository binding' }));
  fill(f, 'Woodpecker repository ID 1', '9007199254740991');
  fill(f, 'Repository full name 1', 'acme/*');
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/exact owner\/name/);
  fill(f, 'Repository full name 1', 'acme/app');
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/required for scoped Woodpecker/);
  expect(add).not.toHaveBeenCalled();
  fill(f, 'Repository node ID 1 (optional)', 'forge:repo');
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith(expect.objectContaining({ woodpecker: { repositories: [{ id: 9007199254740991, fullName: 'acme/app', nodeID: 'forge:repo' }] } }), 'fixture-token', 'fixture-admin'));
});

test('native CI does not inherit hidden generic fields and switching back preserves generic add semantics', async () => {
  const add = vi.fn(async (source: SourceInfo) => source);
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={async () => ({ sources: [] })} add={add} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  const f = within(form);
  fireEvent.change(screen.getByLabelText('Admin key', { selector: 'input' }), { target: { value: 'fixture-admin' } });
  fill(f, 'Name', 'generic'); fill(f, 'Repository', 'acme/app'); fill(f, 'Endpoint (optional)', 'https://forge.example');
  fill(f, 'Priority labels (optional)', 'bug=P1');
  fill(f, 'Kind', 'woodpecker'); fill(f, 'Instance URL', 'https://ci.example'); fill(f, 'Token (required)', 'fixture-token');
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'generic', kind: 'woodpecker', repo: 'https://ci.example', woodpecker: {} }, 'fixture-token', 'fixture-admin'));
  fill(f, 'Name', 'generic2'); fill(f, 'Repository', 'acme/app'); fill(f, 'Endpoint (optional)', 'https://forge.example'); fill(f, 'Priority labels (optional)', 'bug=P1');
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'generic2', kind: 'github', repo: 'acme/app', endpoint: 'https://forge.example', priorityLabels: { bug: 'P1' } }, '', 'fixture-admin'));
});

for (const kind of ['jenkins', 'woodpecker'] as const) {
  test.each([
    { name: 'empty-userinfo', url: 'https://@ci.example/One' },
    { name: 'backslash', url: 'https://ci.example\\One\\..\\Other' },
    { name: 'raw-control', url: 'https://ci.example/con\u0001text' },
  ])(`${kind} refuses raw instance URL $name locally and retains the token`, async ({ url }) => {
    const { f, form, add } = await formFor(kind);
    if (kind === 'jenkins') { fill(f, 'Jenkins username', 'reader'); fill(f, 'Exact Jenkins leaf job', 'build'); }
    fill(f, 'Instance URL', url);
    fireEvent.submit(form);
    expect(add).not.toHaveBeenCalled();
    expect(f.getByLabelText(/^Token/)).toHaveValue('fixture-token');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Instance URL/);
  });

  test.each(['http', 'https'])(`${kind} preserves a valid %s case-sensitive instance prefix`, async (scheme) => {
    const { f, form, add } = await formFor(kind);
    if (kind === 'jenkins') { fill(f, 'Jenkins username', 'reader'); fill(f, 'Exact Jenkins leaf job', 'folder/Build app'); }
    const repo = `${scheme}://ci.example/One/`;
    fill(f, 'Instance URL', repo);
    fireEvent.submit(form);
    await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'native-ci', kind, repo,
      ...(kind === 'jenkins' ? { jenkins: { username: 'reader', job: 'folder/Build app', profile: 'core' } } : { woodpecker: {} }),
    }, 'fixture-token', 'fixture-admin'));
    expect(f.getByLabelText(/^Token/)).toHaveValue('');
  });
}
