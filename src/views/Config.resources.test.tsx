import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { Config } from './Config';
import type { Item, Settings, SourceInfo } from '../lib/api';

const settings: Settings = { mode: 'solo', isolation: 'shared', addr: ':8080', storePath: 'fixture.db', sources: [], slos: [], views: [], workspaces: [], defaultWorkspaces: [] };
const options = { kubernetes: ['deployments', 'events'], flux: ['kustomizations', 'helmreleases'] };
const catalog = async (): Promise<Item[]> => Object.entries(options).map(([kind, selectors]) => ({ id: `adapter-kind:${kind}`, kind: 'Adapter', status: 'available', title: kind, blockedBy: 0, unblocks: 0, manifest: { kind, version: '1.0.0', capabilities: [], configSchema: { properties: { resources: { type: 'array', minItems: 1, uniqueItems: true, items: { type: 'string', enum: selectors } } } } } }));
async function formFor(kind: string, add = vi.fn(async (source: SourceInfo) => source), loadAdapters = catalog) {
 render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={async () => ({ sources: [] })} loadAdapters={loadAdapters} add={add} />);
 const form = await screen.findByRole('form', { name: 'Add source' }); const f = within(form);
 fireEvent.change(screen.getByLabelText('Admin key', { selector: 'input' }), { target: { value: 'fixture-admin' } });
 fireEvent.change(f.getByLabelText('Kind'), { target: { value: kind } });
 fireEvent.change(f.getByLabelText('Name'), { target: { value: 'selected' } });
 fireEvent.change(f.getByLabelText('Instance URL'), { target: { value: 'https://ops.example/prefix' } });
 return { form, f, add };
}

test.each(['kubernetes', 'flux'] as const)('%s sends selected LIST resources from the served catalog', async (kind) => {
 const { form, f, add } = await formFor(kind);
 fireEvent.click(f.getByRole('button', { name: 'Choose resources' }));
 const first = await f.findByRole('checkbox', { name: options[kind][0] });
 const second = f.getByRole('checkbox', { name: options[kind][1] });
 expect(first).toBeChecked(); fireEvent.click(second);
 fireEvent.change(f.getByLabelText(/^Token/), { target: { value: 'fixture-token' } });
 fireEvent.submit(form);
 await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'selected', kind, repo: 'https://ops.example/prefix', resources: options[kind] }, 'fixture-token', 'fixture-admin'));
 expect(f.getByLabelText(/^Token/)).toHaveValue('');
});

test('events-only has no deployment health options, empty selection refuses and defaults remain omitted', async () => {
 const { form, f, add } = await formFor('kubernetes');
 fireEvent.click(f.getByRole('button', { name: 'Choose resources' }));
 const deployment = await f.findByRole('checkbox', { name: 'deployments' });
 fireEvent.click(deployment); fireEvent.submit(form);
 expect(await screen.findByRole('alert')).toHaveTextContent(/at least one resource/i); expect(add).not.toHaveBeenCalled();
 fireEvent.click(f.getByRole('checkbox', { name: 'events' }));
 expect(f.queryByLabelText('Healthy statuses (optional)')).toBeNull();
 expect(f.queryByLabelText('Unhealthy statuses (optional)')).toBeNull();
 fireEvent.submit(form);
 await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'selected', kind: 'kubernetes', repo: 'https://ops.example/prefix', resources: ['events'] }, '', 'fixture-admin'));
});

test('restoring defaults omits selectors and keeps token clearing on rejected requests', async () => {
 const add = vi.fn(async () => { throw new Error('fixture refusal'); });
 const { form, f } = await formFor('flux', add);
 fireEvent.click(f.getByRole('button', { name: 'Choose resources' }));
 await f.findByRole('checkbox', { name: 'kustomizations' });
 fireEvent.click(f.getByRole('button', { name: 'Use default resources' }));
 fireEvent.change(f.getByLabelText(/^Token/), { target: { value: 'fixture-token' } }); fireEvent.submit(form);
 await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'selected', kind: 'flux', repo: 'https://ops.example/prefix' }, 'fixture-token', 'fixture-admin'));
 expect(await screen.findByRole('alert')).toHaveTextContent('fixture refusal'); expect(f.getByLabelText(/^Token/)).toHaveValue('');
});

test('failed catalog load reports error while allowing unchanged default selection', async () => {
 const { form, f, add } = await formFor('flux', undefined, async () => { throw new Error('catalog unavailable'); });
 fireEvent.click(f.getByRole('button', { name: 'Choose resources' }));
 expect(await screen.findByRole('alert')).toHaveTextContent('catalog unavailable');
 fireEvent.submit(form); await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'selected', kind: 'flux', repo: 'https://ops.example/prefix' }, '', 'fixture-admin'));
});

test('selected HelmRelease mappings cannot classify Unknown as health', async () => {
 const { form, f, add } = await formFor('flux');
 fireEvent.click(f.getByRole('button', { name: 'Choose resources' }));
 await f.findByRole('checkbox', { name: 'kustomizations' });
 fireEvent.click(f.getByRole('checkbox', { name: 'helmreleases' }));
 fireEvent.change(f.getByLabelText('Status mapping (optional)'), { target: { value: 'True=ready, False=bad, Unknown=ready' } });
 fireEvent.submit(form);
 expect(await screen.findByRole('alert')).toHaveTextContent(/Unknown.*Ready/i); expect(add).not.toHaveBeenCalled();
});

test('malformed catalog choices refuse explicit selection', async () => {
 const malformed = async () => (await catalog()).map((item) => ({ ...item, manifest: { ...item.manifest!, configSchema: { properties: { resources: { items: { enum: ['events', 'events'] } } } } } }));
 const { f } = await formFor('kubernetes', undefined, malformed);
 fireEvent.click(f.getByRole('button', { name: 'Choose resources' }));
 expect(await screen.findByRole('alert')).toHaveTextContent(/choices.*unavailable/i);
 expect(f.queryByRole('checkbox', { name: 'events' })).toBeNull();
});

test('late catalog response cannot replace another kind selection', async () => {
 let resolve!: (items: Item[]) => void;
 const pending = new Promise<Item[]>((ready) => { resolve = ready; });
 const { form, f, add } = await formFor('kubernetes', undefined, () => pending);
 fireEvent.click(f.getByRole('button', { name: 'Choose resources' }));
 fireEvent.change(f.getByLabelText('Kind'), { target: { value: 'flux' } });
 resolve(await catalog());
 await waitFor(() => expect(f.getByRole('button', { name: 'Choose resources' })).not.toBeDisabled());
 expect(f.queryByRole('checkbox', { name: 'events' })).toBeNull();
 fireEvent.submit(form);
 await waitFor(() => expect(add).toHaveBeenCalledWith({ name: 'selected', kind: 'flux', repo: 'https://ops.example/prefix' }, '', 'fixture-admin'));
});

test('events-only refuses retained status mappings and hides the irrelevant field', async () => {
 const { form, f, add } = await formFor('kubernetes');
 fireEvent.change(f.getByLabelText('Status mapping (optional)'), { target: { value: 'Warning=resolved' } });
 fireEvent.click(f.getByRole('button', { name: 'Choose resources' }));
 const deployment = await f.findByRole('checkbox', { name: 'deployments' });
 fireEvent.click(f.getByRole('checkbox', { name: 'events' })); fireEvent.click(deployment);
 expect(f.queryByLabelText('Status mapping (optional)')).toBeNull();
 fireEvent.submit(form); expect(await screen.findByRole('alert')).toHaveTextContent(/status mapping.*deployments/i); expect(add).not.toHaveBeenCalled();
});
