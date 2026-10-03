import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { Config } from './Config';
import type { Settings, SourceInfo } from '../lib/api';

const settings: Settings = { mode: 'solo', isolation: 'shared', addr: ':8080', storePath: 'fixture.db', sources: [], slos: [], views: [], workspaces: [], defaultWorkspaces: [] };
const fill = (f: ReturnType<typeof within>, label: string | RegExp, value: string) => fireEvent.change(f.getByLabelText(label), { target: { value } });
async function setup(add = vi.fn(async (source: SourceInfo) => source), keyed = true) {
  render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={async () => ({ sources: [] })} add={add} />);
  const form = await screen.findByRole('form', { name: 'Add source' });
  const f = within(form);
  if (keyed) fireEvent.change(screen.getByLabelText('Admin key', { selector: 'input' }), { target: { value: 'fixture-admin' } });
  expect(f.getByRole('option', { name: 'external' })).toBeInTheDocument();
  return { form, f, add };
}

test('external declaration sends only its closed source fields and no previous provider token', async () => {
  const { form, f, add } = await setup();
  fill(f, 'Name', 'publisher'); fill(f, 'Repository', 'owner/repo');
  fill(f, 'Endpoint (optional)', 'https://old.invalid'); fill(f, /^Priority labels/, 'bug=P1');
  fill(f, /^Token/, 'fixture-old-token');
  fill(f, 'Kind', 'external'); fill(f, 'Owned scope node ID', 'workspace/alpha'); fill(f, 'Version constraint (optional)', '^2');
  for (const label of ['Repository', 'Endpoint (optional)', 'Priority labels (optional)']) expect(f.queryByLabelText(label)).toBeNull();
  expect(f.queryByLabelText(/^Token/)).toBeNull(); expect(f.queryByRole('button', { name: 'List repositories' })).toBeNull();
  fireEvent.submit(form);
  await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'publisher', kind: 'external', repo: '', scope: 'workspace/alpha', version: '^2' }, '', 'fixture-admin'));
  expect(f.getByLabelText('Kind')).toHaveValue('github');
  expect(f.getByLabelText(/^Token/)).toHaveValue('');
});

test('missing owned scope refuses the declaration and preserves the draft', async () => {
  const { form, f, add } = await setup();
  fill(f, 'Kind', 'external'); fill(f, 'Name', 'publisher'); fill(f, 'Version constraint (optional)', '^2');
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/scope/i);
  expect(add).not.toHaveBeenCalled(); expect(f.getByLabelText('Name')).toHaveValue('publisher');
  expect(f.getByLabelText('Version constraint (optional)')).toHaveValue('^2');
});

test('server refusal preserves owned scope, version and admin draft for correction', async () => {
  const add = vi.fn(async (_source: SourceInfo) => { throw new Error('Version constraint does not match registered publisher'); });
  const { form, f } = await setup(add);
  fill(f, 'Kind', 'external'); fill(f, 'Name', 'publisher'); fill(f, 'Owned scope node ID', 'workspace/alpha'); fill(f, 'Version constraint (optional)', '^99');
  fireEvent.submit(form);
  expect(await screen.findByRole('alert')).toHaveTextContent(/does not match/);
  expect(f.getByLabelText('Owned scope node ID')).toHaveValue('workspace/alpha'); expect(f.getByLabelText('Version constraint (optional)')).toHaveValue('^99');
  expect(screen.getByLabelText('Admin key', { selector: 'input' })).toHaveValue('fixture-admin');
});

test('keyless external declaration cannot write and switching kinds resets its binding draft', async () => {
  const { form, f, add } = await setup(undefined, false);
  fill(f, 'Kind', 'external'); fill(f, 'Name', 'publisher'); fill(f, 'Owned scope node ID', 'workspace/alpha'); fill(f, 'Version constraint (optional)', '^2');
  expect(f.getByRole('button', { name: 'Add source' })).toBeDisabled(); fireEvent.submit(form); expect(add).not.toHaveBeenCalled();
  fill(f, 'Kind', 'github'); fill(f, 'Kind', 'external'); expect(f.getByLabelText('Owned scope node ID')).toHaveValue(''); expect(f.getByLabelText('Version constraint (optional)')).toHaveValue('');
});

test.each(['name-and-binding', 'binding-only'])('successful in-flight declaration retains a newer external draft: %s', async (edit) => {
  let resolve!: (source: SourceInfo) => void;
  const add = vi.fn((_source: SourceInfo) => new Promise<SourceInfo>((done) => { resolve = done; }));
  const { form, f } = await setup(add);
  fill(f, 'Kind', 'external'); fill(f, 'Name', 'publisher'); fill(f, 'Owned scope node ID', 'workspace/alpha');
  fireEvent.submit(form); await waitFor(() => expect(add).toHaveBeenCalledTimes(1));
  if (edit === 'name-and-binding') fill(f, 'Name', 'publisher-next');
  fill(f, 'Owned scope node ID', 'workspace/beta'); fill(f, 'Version constraint (optional)', '~3');
  await act(async () => resolve({ name: 'publisher', kind: 'external', repo: '', scope: 'workspace/alpha' }));
  expect(f.getByLabelText('Name')).toHaveValue(edit === 'name-and-binding' ? 'publisher-next' : 'publisher'); expect(f.getByLabelText('Owned scope node ID')).toHaveValue('workspace/beta'); expect(f.getByLabelText('Version constraint (optional)')).toHaveValue('~3');
});
