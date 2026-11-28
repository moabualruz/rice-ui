import { expect, test, vi } from 'vitest';

import { NativeWorkflowInteraction, WorkflowEditor } from '../src/workflow/index.js';
import { memoryStorage, sequentialIds, workflowContext } from './fixtures/workflow-context.mjs';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const make = (ports = {}, overrides = {}) => new WorkflowEditor(workflowContext(overrides) as never, sequentialIds(), ports);
const readonly = { capability: { status: 'current', allowed: [], offlineEditing: false } };

test('panes, modes and Back: Back closes a gesture first, then returns to the outline, then releases', () => {
  const interaction = new NativeWorkflowInteraction(make());
  const seen = vi.fn();
  const stop = interaction.subscribe(seen);
  interaction.pane('results');
  expect(interaction.snapshot().pane).toBe('results');
  interaction.mode('pan');
  expect(interaction.begin([{ x: 10, y: 10 }])).toBe(true);
  expect(interaction.back()).toBe(true);
  expect(interaction.snapshot().gesture).toBe(false);
  expect(interaction.back()).toBe(true);
  expect(interaction.snapshot().pane).toBe('outline');
  expect(interaction.back()).toBe(false);
  stop();
  const calls = seen.mock.calls.length;
  interaction.pane('canvas');
  expect(seen.mock.calls.length).toBe(calls);
  const locked = new NativeWorkflowInteraction(make({}, readonly));
  locked.mode('move');
  expect(locked.snapshot().mode).toBe('select');
});

test('a prepared parallel construct carries its join; stale or missing proposals are refused', () => {
  const editor = make();
  const interaction = new NativeWorkflowInteraction(editor);
  interaction.proposal({ targets: {} });
  expect(interaction.snapshot().proposal).toBeNull();
  expect(interaction.applyProposal()).toBe(false);
  interaction.prepare('parallel');
  const proposal = interaction.snapshot().proposal;
  expect(proposal?.companion).toMatchObject({ kind: 'join' });
  expect(interaction.snapshot().pane).toBe('inspector');
  const group = vi.spyOn(editor, 'proposeGroup').mockReturnValue(true);
  interaction.proposal({ targets: { next: 'held' }, companionTargets: { next: 'done' } });
  expect(interaction.applyProposal()).toBe(true);
  expect(group).toHaveBeenCalledWith(expect.any(Array), expect.arrayContaining([expect.objectContaining({ route: 'next', to: 'held' })]));
  expect(interaction.snapshot().proposal).toBeNull();
  interaction.inspect('ghost');
  expect(interaction.snapshot().proposal).toBeNull();
  interaction.inspect('reroute');
  editor.layout({ ...editor.snapshot().presentation, labels: { reroute: 'x' } });
  const stale = interaction.snapshot().proposal;
  expect(stale?.revision).toBe(4);
  vi.spyOn(editor, 'snapshot').mockReturnValue({ ...editor.snapshot(), model: { ...editor.snapshot().model!, revision: 5 } });
  expect(interaction.applyProposal()).toBe(false);
  expect(interaction.replaceProposal('reroute')).toBe(false);
  expect(interaction.snapshot().error).toBe('native.stale-proposal');
});

test('replace, reconnect, remove with repair and input retained per revision go through the editor', () => {
  const editor = make();
  const interaction = new NativeWorkflowInteraction(editor);
  interaction.inspect('reroute');
  const replace = vi.spyOn(editor, 'replace').mockReturnValue(true);
  expect(interaction.replaceProposal('reroute')).toBe(true);
  expect(replace).toHaveBeenCalledWith('reroute', expect.objectContaining({ kind: 'action' }));
  const apply = vi.spyOn(editor, 'apply');
  expect(interaction.reconnect('e7', 'held')).toBe(true);
  expect(apply).toHaveBeenCalledWith('Native reconnect route', [expect.objectContaining({ kind: 'edge.reconnect' })]);
  expect(interaction.reconnect('ghost', 'held')).toBe(false);
  const redirect = vi.spyOn(editor, 'removeAndRedirect').mockReturnValue(true);
  interaction.remove('await-handover', 'done');
  expect(redirect).toHaveBeenCalledWith('await-handover', 'done');
  interaction.input('unknown-key', 'x');
  interaction.input('import', '{}');
  expect(interaction.snapshot().inputs.import).toBe('{}');
  const metadata = vi.spyOn(editor, 'proposeMetadata').mockReturnValue(true);
  const sources = vi.spyOn(editor, 'sources').mockReturnValue(true);
  const importModel = vi.spyOn(editor, 'importModel').mockReturnValue(true);
  expect(interaction.applyMetadata({})).toBe(true);
  expect(interaction.applySources([])).toBe(true);
  expect(interaction.importModel('{}')).toBe(true);
  expect([metadata, sources, importModel].map((spy) => spy.mock.calls.length)).toEqual([1, 1, 1]);
  vi.spyOn(editor, 'snapshot').mockReturnValue({ ...editor.snapshot(), model: { ...editor.snapshot().model!, revision: 9 } });
  expect(interaction.importModel('{}')).toBe(false);
  expect(interaction.snapshot().error).toBe('native.stale-proposal');
});

test('pinch turns into pan and back, zoom anchors, and a finished gesture commits presentation only', () => {
  const editor = make();
  const interaction = new NativeWorkflowInteraction(editor);
  expect(interaction.begin([])).toBe(false);
  expect(interaction.begin([{ x: 1, y: 1 }])).toBe(false);
  interaction.mode('pan');
  expect(interaction.begin([{ x: 0, y: 0 }])).toBe(true);
  interaction.update([
    { x: 0, y: 0 },
    { x: 100, y: 0 },
  ]);
  interaction.update([
    { x: 0, y: 0 },
    { x: 200, y: 0 },
  ]);
  expect(interaction.snapshot().viewport.zoom).toBeCloseTo(2);
  interaction.update([{ x: 5, y: 5 }]);
  interaction.update([{ x: 15, y: 25 }]);
  interaction.update([{ x: Number.NaN, y: 0 }]);
  const hash = editor.snapshot().semanticHash;
  interaction.finish();
  expect(editor.snapshot().presentation.viewport.zoom).toBeCloseTo(2);
  expect(editor.snapshot().semanticHash).toBe(hash);
  interaction.finish();
  interaction.zoom(0.5, { x: 0, y: 0 });
  expect(interaction.snapshot().viewport.zoom).toBeCloseTo(1);
  interaction.mode('move');
  expect(interaction.begin([{ x: 0, y: 0 }])).toBe(false);
});

test('incomplete input is written to protected storage and read back only for the same scope and revision', async () => {
  const storage = memoryStorage();
  const editor = make({ storage: storage.port });
  const interaction = new NativeWorkflowInteraction(editor);
  interaction.inspect('reroute');
  interaction.input('facts', '{"a":1}');
  await flush();
  await flush();
  expect(interaction.snapshot().storage).toBe('ready');
  const [key] = [...storage.rows.keys()];
  expect(key).toBe('protected.workflow.native-input.v1');
  const restarted = new NativeWorkflowInteraction(make({ storage: storage.port }));
  await restarted.recoverInput();
  expect(restarted.snapshot().inputs.facts).toBe('{"a":1}');
  expect(restarted.snapshot().recoverable).not.toBeNull();
  restarted.restoreInput();
  expect(restarted.snapshot().pane).toBe('inspector');
  expect(restarted.snapshot().proposal).not.toBeNull();

  await flush();
  await flush();
  const raw = JSON.parse(storage.rows.get(key) as string);
  storage.rows.set(key, JSON.stringify({ ...raw, revision: 3 }));
  const conflicted = new NativeWorkflowInteraction(make({ storage: storage.port }));
  await conflicted.recoverInput();
  expect(conflicted.snapshot().storage).toBe('conflict');
  conflicted.restoreInput();
  expect(conflicted.snapshot().proposal).toBeNull();

  storage.rows.set(key, JSON.stringify({ ...raw, scope: 'another' }));
  const foreign = new NativeWorkflowInteraction(make({ storage: storage.port }));
  await foreign.recoverInput();
  expect(foreign.snapshot().error).toBe('native.storage-unavailable');
  storage.rows.delete(key);
  const empty = new NativeWorkflowInteraction(make({ storage: storage.port }));
  await empty.recoverInput();
  expect(empty.snapshot().inputs).toEqual({});
});

test('a failing storage write says storage is unavailable; dispose stops listening', async () => {
  const editor = make({
    storage: {
      getItem: async () => null,
      setItem: async () => {
        throw new Error('locked');
      },
      removeItem: async () => {},
    },
  });
  const interaction = new NativeWorkflowInteraction(editor);
  interaction.pane('results');
  await flush();
  await flush();
  expect(interaction.snapshot()).toMatchObject({ storage: 'unavailable', error: 'native.storage-unavailable' });
  interaction.dispose();
  const seen = vi.fn();
  interaction.subscribe(seen);
  editor.select('reroute');
  expect(seen).not.toHaveBeenCalled();
});
