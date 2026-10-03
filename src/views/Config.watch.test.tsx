import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { Config } from './Config';
import type { Item, Settings, SourceInfo } from '../lib/api';

const settings: Settings = { mode: 'solo', isolation: 'shared', addr: ':8080', storePath: 'fixture.db', sources: [], slos: [], views: [], workspaces: [], defaultWorkspaces: [] };
const watchSchema = { type: 'object', additionalProperties: false, 'x-requires-own-token': true, 'x-min-request-timeout-seconds': 2, required: ['windowSeconds', 'maxFrames', 'maxFrameBytes'], properties: { windowSeconds: { type: 'integer', minimum: 3, maximum: 30, 'x-suggested-default': 10 }, maxFrames: { type: 'integer', minimum: 1, maximum: 10000, 'x-suggested-default': 1000 }, maxFrameBytes: { type: 'integer', minimum: 1, maximum: 16777216, 'x-suggested-default': 1048576 } } };
const catalog = async (): Promise<Item[]> => ['kubernetes', 'flux'].map(kind => ({ id: `adapter-kind:${kind}`, kind: 'Adapter', status: 'available', title: kind, blockedBy: 0, unblocks: 0, manifest: { kind, version: '1.0.0', capabilities: [], configSchema: { properties: { watch: watchSchema } } } }));
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (error: Error) => void; const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
const fill = (f: ReturnType<typeof within>, label: string, value: string) => fireEvent.change(f.getByLabelText(label), { target: { value } });
async function formFor(kind: string, add = vi.fn(async (source: SourceInfo) => source), loadAdapters = catalog) {
 render(<Config load={async () => settings} loadDeps={async () => []} loadHealth={async () => ({ sources: [] })} loadAdapters={loadAdapters} add={add} />);
 const form = await screen.findByRole('form', { name: 'Add source' }); const f = within(form);
 fireEvent.change(screen.getByLabelText('Admin key', { selector: 'input' }), { target: { value: 'fixture-admin' } });
 fill(f, 'Kind', kind); fill(f, 'Name', 'watched'); fill(f, 'Instance URL', 'https://cluster.invalid/One');
 return { form, f, add };
}
async function enable(f: ReturnType<typeof within>) { fireEvent.click(f.getByRole('button', { name: 'Enable finite watch' })); await f.findByLabelText('Watch window seconds'); }

test.each(['kubernetes','flux'])('%s default is off, explicit watch sends generated typed policy and clears after success', async kind => {
 const { form, f, add } = await formFor(kind); expect(f.queryByLabelText('Watch window seconds')).toBeNull(); await enable(f);
 expect(f.getByLabelText('Watch window seconds')).toHaveValue('10'); expect(f.getByLabelText('Watch frame limit')).toHaveValue('1000'); expect(f.getByLabelText('Watch frame byte limit')).toHaveValue('1048576');
 fill(f, 'Watch window seconds', '3'); fill(f, 'Watch frame limit', '7'); fill(f, 'Watch frame byte limit', '4096'); fireEvent.change(f.getByLabelText(/^Token/), { target: { value: 'fixture-token' } }); fireEvent.submit(form);
 await waitFor(() => expect(add).toHaveBeenCalledWith({name:'watched',kind,repo:'https://cluster.invalid/One',watch:{windowSeconds:3,maxFrames:7,maxFrameBytes:4096}},'fixture-token','fixture-admin')); expect(f.getByLabelText(/^Token/)).toHaveValue(''); expect(f.queryByLabelText('Watch window seconds')).toBeNull();
});

test.each([['Watch window seconds','1'],['Watch window seconds','2'],['Watch window seconds','31'],['Watch window seconds','3.5'],['Watch frame limit','0'],['Watch frame limit','10001'],['Watch frame byte limit','16777217']])('invalid public %s=%s preserves draft and sends no request', async (label,value) => {
 const {form,f,add}=await formFor('kubernetes'); await enable(f); fill(f,label,value); fireEvent.change(f.getByLabelText(/^Token/),{target:{value:'fixture-token'}});fireEvent.submit(form);expect(await screen.findByRole('alert')).toHaveTextContent(/watch/i);expect(add).not.toHaveBeenCalled();expect(f.getByLabelText(label)).toHaveValue(value);expect(f.getByLabelText(/^Token/)).toHaveValue('fixture-token');
});

test.each(['credential','timeout','wire'])('watch %s restriction sends no request and retains enabled policy', async mode => {
 const {form,f,add}=await formFor('flux');await enable(f);if(mode!=='credential')fireEvent.change(f.getByLabelText(/^Token/),{target:{value:'fixture-token'}});if(mode==='timeout')fill(f,'Request timeout seconds (optional)','1');if(mode==='wire')fill(f,'Response byte limit (optional)','4096');fireEvent.submit(form);expect(await screen.findByRole('alert')).toHaveTextContent(/watch/i);expect(add).not.toHaveBeenCalled();expect(f.getByLabelText('Watch window seconds')).toHaveValue('10');
});

test('disable omits watch and unsupported kind switch removes policy', async () => {
 const {form,f,add}=await formFor('kubernetes');await enable(f);fireEvent.click(f.getByRole('button',{name:'Disable watch'}));fireEvent.submit(form);await waitFor(()=>expect(add).toHaveBeenCalledWith({name:'watched',kind:'kubernetes',repo:'https://cluster.invalid/One'},'','fixture-admin'));
 fill(f,'Kind','flux');fill(f,'Name','next');fill(f,'Instance URL','https://other.invalid');await enable(f);fill(f,'Kind','argocd');expect(f.queryByRole('button',{name:'Enable finite watch'})).toBeNull();expect(f.queryByLabelText('Watch window seconds')).toBeNull();fireEvent.submit(form);await waitFor(()=>expect(add).toHaveBeenLastCalledWith({name:'next',kind:'argocd',repo:'https://other.invalid'},'','fixture-admin'));
});

test.each(['resolve','reject'])('obsolete watch catalog %s cannot overwrite successful Add/reset', async outcome => {
 const held=deferred<Item[]>();const {form,f,add}=await formFor('kubernetes',undefined,()=>held.promise);fireEvent.click(f.getByRole('button',{name:'Enable finite watch'}));fireEvent.submit(form);await waitFor(()=>expect(add).toHaveBeenCalledTimes(1));await screen.findByText(/Added watched/);await act(async()=>outcome==='resolve'?held.resolve(await catalog()):held.reject(new Error('obsolete catalog failure')));expect(screen.queryByText('obsolete catalog failure')).toBeNull();expect(f.queryByLabelText('Watch window seconds')).toBeNull();expect(screen.getByText(/Added watched/)).toBeInTheDocument();
});

test('missing catalog policy refuses enablement but keeps ordinary default-OFF source usable', async () => {
 const {form,f,add}=await formFor('flux',undefined,async()=>[]);fireEvent.click(f.getByRole('button',{name:'Enable finite watch'}));expect(await screen.findByRole('alert')).toHaveTextContent(/Watch policy is unavailable/);expect(f.queryByLabelText('Watch window seconds')).toBeNull();fireEvent.submit(form);await waitFor(()=>expect(add).toHaveBeenCalledWith({name:'watched',kind:'flux',repo:'https://cluster.invalid/One'},'','fixture-admin'));
});

test('a caller without the admin key cannot enable watch or submit its source', async () => {
 const add=vi.fn(async(source:SourceInfo)=>source);const loadAdapters=vi.fn(catalog);render(<Config load={async()=>settings} loadDeps={async()=>[]} loadHealth={async()=>({sources:[]})} loadAdapters={loadAdapters} add={add}/>);const form=await screen.findByRole('form',{name:'Add source'});const f=within(form);fill(f,'Kind','kubernetes');fill(f,'Name','watched');fill(f,'Instance URL','https://cluster.invalid');expect(f.getByRole('button',{name:'Enable finite watch'})).toBeDisabled();fireEvent.click(f.getByRole('button',{name:'Enable finite watch'}));fireEvent.submit(form);expect(loadAdapters).not.toHaveBeenCalled();expect(add).not.toHaveBeenCalled();
});

test.each(['runtime','retention','workspace','add','remove'])('shared %s writer refuses a keyless UI attempt', async operation => {
 const save=vi.fn(async()=>({}));const add=vi.fn(async(source:SourceInfo)=>source);const remove=vi.fn(async()=>({secretDeleted:false,pruned:[]}));
 render(<Config load={async()=>({...settings,retention:{snapshots:'27w',events:'off',metrics:'90d'},sources:[{name:'owned',kind:'github',repo:'acme/owned'}]})} loadDeps={async()=>[]} loadHealth={async()=>({sources:[]})} save={save} add={add} remove={remove}/>);await screen.findByLabelText('Address');
 if(operation==='runtime'){fireEvent.change(screen.getByLabelText('Address'),{target:{value:':9090'}});fireEvent.submit(screen.getByRole('form',{name:'Edit runtime'}));}
 if(operation==='retention'){fireEvent.change(screen.getByLabelText('Snapshots'),{target:{value:'12w'}});fireEvent.submit(screen.getByRole('form',{name:'Edit retention'}));}
 if(operation==='workspace'){const f=within(screen.getByRole('form',{name:'Add workspace'}));fill(f,'Name','one');fireEvent.change(f.getByLabelText(/Repositories/),{target:{value:'acme/one'}});fireEvent.submit(screen.getByRole('form',{name:'Add workspace'}));}
 if(operation==='add'){const f=within(screen.getByRole('form',{name:'Add source'}));fill(f,'Name','one');fill(f,'Repository','acme/one');fireEvent.submit(screen.getByRole('form',{name:'Add source'}));}
 if(operation==='remove'){const button=screen.getByRole('button',{name:'Remove owned'});expect(button).toBeDisabled();fireEvent.click(button);}
 expect(save).not.toHaveBeenCalled();expect(add).not.toHaveBeenCalled();expect(remove).not.toHaveBeenCalled();
});
