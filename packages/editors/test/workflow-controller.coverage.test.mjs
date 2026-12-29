import assert from 'node:assert/strict';
import { canonicalJson } from '@moabualruz/rice-flow-model';
import { test } from 'vitest';
import { semanticIdentity, WORKFLOW_PACKAGE_FORMAT, WorkflowEditor } from '../src/workflow/index.ts';
import { workflowModel } from './fixtures/models.mjs';

// Branch coverage for the workflow document owner: permission, history, layout, structural helpers, import, drafts,
// save outcomes, lookup, simulation, inspection, current authority and revocation. Ports are synthetic.
const copy = (value) => JSON.parse(JSON.stringify(value));
const presentation = { positions: { reroute: { x: 80, y: 40 } }, labels: { reroute: 'Reroute' }, viewport: { x: 0, y: 0, zoom: 1 }, collapsed: [] };
const source = { resource: 'synthetic/source', revision: 'v1', sha256: 'a'.repeat(64), nodeIds: ['reroute'] };
const context = (overrides = {}) => ({
  scopeKey: 'scope/workflow',
  namespace: 'drafts.workflow',
  serverRevision: 4,
  model: copy(workflowModel),
  presentation: copy(presentation),
  sources: [copy(source)],
  capability: { status: 'current', allowed: ['edit', 'save', 'simulate', 'inspect'], offlineEditing: false },
  ...overrides,
});
function storage() {
  const rows = new Map();
  return {
    rows,
    port: {
      getItem: async (key) => rows.get(key) ?? null,
      setItem: async (key, value) => {
        rows.set(key, value);
      },
      removeItem: async (key) => {
        rows.delete(key);
      },
    },
  };
}
let counter = 0;
const ids = () => `id${++counter}`;
const editor = (ports = {}, ctx = context(), options) => new WorkflowEditor(ctx, ids, ports, options);
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

test('construction refuses unowned contexts and a missing context has no authority', () => {
  assert.throws(() => editor({}, context({ serverRevision: 9 })), /authoring.invalid-owned-model/);
  assert.throws(() => editor({}, context({ scopeKey: '' })), /authoring.invalid-owned-model/);
  assert.throws(() => editor({}, context({ presentation: { ...presentation, positions: { ghost: { x: 0, y: 0 } } } })), /authoring.invalid-owned-model/);
  const empty = new WorkflowEditor(null, ids);
  assert.equal(empty.snapshot().model, null);
  assert.equal(empty.allowed('edit'), false);
  assert.equal(empty.apply('x', []), false);
  assert.equal(empty.snapshot().error, 'authoring.permission-unavailable');
  assert.equal(empty.diff(workflowModel), null);
  assert.throws(() => empty.exportModel(), /authoring.unavailable/);
  assert.equal(empty.connect('a', 'b', 'next'), false);
  assert.equal(empty.proposeNode({ id: 'x' }, []), false);
  assert.equal(empty.proposeGroup([], []), false);
  assert.equal(empty.proposeMetadata({}), false);
  assert.equal(empty.replace('a', { id: 'b' }), false);
  assert.equal(empty.duplicate('a'), false);
  assert.equal(empty.removeAndRedirect('a', 'b'), false);
  assert.equal(empty.importModel('{}'), false);
  assert.equal(empty.restoreRecovery(), false);
  assert.equal(empty.resolveCurrent(true), false);
  empty.layout(presentation);
  empty.undo();
  empty.redo();
  empty.undoLayout();
  empty.redoLayout();
  assert.equal(empty.snapshot().presentation.viewport.zoom, 1);
});

test('selection, listeners, ids, permissions and stale offline editing', () => {
  const e = editor();
  let calls = 0;
  const off = e.subscribe(() => calls++);
  e.select('ghost');
  assert.equal(e.snapshot().selected, null);
  e.select('e1');
  assert.equal(e.snapshot().selected, 'e1');
  e.select(null);
  off();
  e.select('reroute');
  assert.equal(calls, 2);
  assert.match(e.mintId(), /^node\./);
  assert.match(e.mintId('edge'), /^edge\./);
  assert.equal(e.allowed('save'), false, 'no save port');
  assert.equal(e.allowed('simulate'), false);
  assert.equal(e.allowed('inspect'), false);
  const stale = editor({}, context({ capability: { status: 'stale', allowed: ['edit'], offlineEditing: true } }));
  assert.equal(stale.allowed('edit'), true);
  const staleOnline = editor({}, context({ capability: { status: 'stale', allowed: ['edit'], offlineEditing: false } }));
  assert.equal(staleOnline.allowed('edit'), false);
});

test('semantic and layout history, invalid edits and invalid layouts', () => {
  const e = editor();
  assert.equal(e.apply('bad', [{ kind: 'node.delete', id: 'ghost' }]), false);
  assert.equal(e.snapshot().error, 'authoring.invalid-edit');
  assert.equal(e.proposeNode({ id: 'extra', kind: 'end', disposition: 'held' }, []), true);
  assert.equal(e.snapshot().canUndo, true);
  e.undo();
  assert.equal(
    e.snapshot().model.nodes.some((n) => n.id === 'extra'),
    false,
  );
  assert.equal(e.snapshot().canRedo, true);
  e.redo();
  assert.equal(
    e.snapshot().model.nodes.some((n) => n.id === 'extra'),
    true,
  );
  e.layout({ ...presentation, positions: { ghost: { x: 1, y: 1 } } });
  assert.equal(e.snapshot().error, 'authoring.invalid-layout');
  e.undoLayout();
  e.redoLayout();
  const moved = { ...presentation, viewport: { x: 5, y: 5, zoom: 2 } };
  e.layout(moved);
  e.undoLayout();
  assert.equal(e.snapshot().presentation.viewport.zoom, 1);
  e.redoLayout();
  assert.equal(e.snapshot().presentation.viewport.zoom, 2);
});

test('connect creates and reconnects routes; sources, reorder, metadata and group proposals are validated', () => {
  const e = editor();
  assert.equal(e.connect('ghost', 'done', 'next'), false);
  assert.equal(e.connect('reroute', 'done', 'result'), true, 'an existing result route is reconnected');
  assert.equal(e.snapshot().model.edges.find((edge) => edge.id === 'e5').to, 'done');
  assert.equal(e.connect('eligibility', 'done', 'outcome:permit'), true);
  assert.equal(e.connect('eligibility', 'done', 'branch:x'), false);
  assert.equal(e.sources([{ ...source, nodeIds: ['ghost'] }]), false);
  assert.equal(e.snapshot().error, 'authoring.invalid-source-mapping');
  assert.equal(e.sources([{ ...source, revision: 'v2' }]), true);
  assert.equal(e.snapshot().sources[0].revision, 'v2');
  assert.equal(e.reorder('reroute', 'steps', []), false);
  assert.equal(e.proposeMetadata({ inputs: 'bad', dependencies: {} }), false);
  assert.equal(e.proposeMetadata(null), false);
  const model = e.snapshot().model;
  assert.equal(e.proposeMetadata({ inputs: model.inputs, dependencies: model.dependencies }), true);
  assert.equal(e.proposeGroup([{ id: 'loose', kind: 'nope' }], []), false);
  assert.equal(e.snapshot().error, 'authoring.invalid-group');
  assert.equal(e.proposeNode(null, []), false);
  assert.equal(e.proposeNode({ id: 3 }, []), false);
  assert.equal(e.proposeNode({ id: 'bad', kind: 'nope' }, []), false);
  assert.equal(e.snapshot().error, 'authoring.invalid-edit');
});

test('replace, duplicate and redirect guard their inputs', () => {
  const e = editor();
  assert.equal(e.replace('reroute', { id: 'reroute' }), false);
  assert.equal(e.replace('reroute', null), false);
  assert.equal(e.replace('reroute', { id: 7 }), false);
  assert.equal(e.replace('reroute', { id: 'bad', kind: 'nope' }), false);
  assert.equal(e.snapshot().error, 'authoring.invalid-replacement');
  assert.equal(e.replace('start', { id: 'start-2', kind: 'start' }), false);
  assert.equal(e.snapshot().error, 'authoring.start-replacement-requires-new-lineage');
  assert.equal(e.duplicate('ghost'), false);
  const before = e.snapshot().model.nodes.length;
  e.duplicate('done');
  assert.ok(e.snapshot().model.nodes.length >= before);
  assert.equal(e.removeAndRedirect('start', 'done'), false);
  assert.equal(e.removeAndRedirect('done', 'done'), false);
  assert.equal(e.removeAndRedirect('done', 'ghost'), false);
});

test('import refuses unsupported text, other lineages and reused or changed ids; the package format is an option', () => {
  const e = editor({}, context(), { packageFormat: 'product.workflow/1' });
  assert.equal(e.previewImport('not json'), null);
  assert.equal(e.snapshot().error, 'authoring.unsupported-import');
  assert.equal(e.previewImport('{"format":"product.workflow/1","model":{},"extra":1}'), null);
  const pkg = JSON.parse(e.exportPackage());
  assert.equal(pkg.format, 'product.workflow/1');
  assert.notEqual(pkg.format, WORKFLOW_PACKAGE_FORMAT);
  assert.equal(e.previewImport(canonicalJson(pkg)).modelId, workflowModel.modelId);
  assert.equal(e.importModel(canonicalJson({ ...pkg, presentation: { ...presentation, positions: { ghost: { x: 0, y: 0 } } } })), false);
  assert.equal(e.importModel('{"schema":"x"}'), false);
  assert.ok(e.snapshot().diagnostics.length > 0);
  const other = { ...copy(workflowModel), modelId: 'other.model' };
  assert.equal(e.importModel(JSON.stringify(other)), false);
  assert.equal(e.snapshot().error, 'authoring.import-lineage-or-base');
  assert.equal(e.proposeNode({ id: 'extra', kind: 'end', disposition: 'held' }, []), true);
  assert.equal(e.remove('extra'), true);
  const reused = copy(workflowModel);
  reused.baseRevision = 4;
  reused.revision = 6;
  reused.nodes.push({ id: 'extra', kind: 'end', disposition: 'held' });
  assert.equal(e.importModel(JSON.stringify(reused)), false);
  assert.equal(e.snapshot().error, 'authoring.reused-or-changed-operation-id');
  const changed = copy(workflowModel);
  changed.baseRevision = 4;
  changed.revision = 6;
  changed.nodes.find((n) => n.id === 'reroute').operation.version = '9.0.0';
  assert.equal(e.importModel(JSON.stringify(changed)), false);
  assert.equal(e.snapshot().error, 'authoring.reused-or-changed-operation-id');
});

test('draft storage failure, corrupt drafts, stale drafts and recovered save targets', async () => {
  const broken = editor({
    storage: {
      getItem: async () => '{"version":2}',
      setItem: async () => {
        throw new Error('disk');
      },
      removeItem: async () => {},
    },
  });
  broken.layout({ ...presentation, viewport: { x: 1, y: 1, zoom: 1 } });
  await settled();
  assert.equal(broken.snapshot().draftStatus, 'unavailable');
  assert.equal(broken.snapshot().error, 'authoring.storage-unavailable');
  await broken.recover();
  assert.equal(broken.snapshot().error, 'authoring.invalid-private-draft');
  const noStorage = editor();
  noStorage.layout({ ...presentation, viewport: { x: 1, y: 1, zoom: 1 } });
  assert.equal(noStorage.snapshot().draftStatus, 'unavailable');
  await noStorage.recover();

  const saved = storage();
  const first = editor({ storage: saved.port });
  first.layout({ ...presentation, viewport: { x: 2, y: 2, zoom: 1 } });
  await settled();
  const draft = JSON.parse(saved.rows.get('drafts.workflow'));
  saved.rows.set('drafts.workflow', JSON.stringify({ ...draft, usedIds: 'bad' }));
  const corrupt = editor({ storage: saved.port });
  await corrupt.recover();
  assert.equal(corrupt.snapshot().error, 'authoring.invalid-private-draft');
  const target = { scopeKey: 'scope/workflow', operationId: 'op-1', hash: 'b'.repeat(64), presentation: '{}', sources: '[]' };
  saved.rows.set('drafts.workflow', JSON.stringify({ ...draft, serverRevision: 3, saveTarget: target }));
  const stale = editor({ storage: saved.port });
  await stale.recover();
  assert.equal(stale.snapshot().draftStatus, 'conflict');
  assert.equal(stale.snapshot().error, 'authoring.stale-draft-base');
  assert.deepEqual(stale.snapshot().save, { status: 'unknown', operationId: 'op-1' });
  assert.equal(stale.restoreRecovery(), false, 'a conflicting draft is never restored over the server');
  saved.rows.delete('drafts.workflow');
  const none = editor({ storage: saved.port });
  await none.recover();
  assert.equal(none.snapshot().recovery, null);
});

test('save outcomes: unavailable, refused, denied, conflict, held release and saved with close', async () => {
  const unavailable = editor();
  assert.equal(await unavailable.save(), null);
  assert.equal(unavailable.snapshot().error, 'authoring.save-unavailable');

  const outcome = async (result, extra = {}) => {
    const saved = storage();
    const e = editor({ storage: saved.port, save: async (input) => result(input), ...extra });
    e.layout({ ...presentation, viewport: { x: 3, y: 3, zoom: 1 } });
    const value = await e.save();
    return { e, value };
  };
  let r = await outcome((input) => ({ status: 'denied', operationId: input.operationId }));
  assert.equal(r.e.snapshot().error, 'authoring.permission-unavailable');
  assert.equal(r.e.snapshot().context.capability.status, 'unavailable');
  r = await outcome((input) => ({ status: 'unavailable', operationId: input.operationId }));
  assert.equal(r.e.snapshot().error, 'authoring.save-unavailable');
  r = await outcome((input) => ({ status: 'refused', operationId: input.operationId, reason: 'policy' }));
  assert.equal(r.e.snapshot().save.status, 'refused');
  r = await outcome((input) => ({ status: 'conflict', operationId: input.operationId, current: { ...copy(workflowModel), revision: 5, baseRevision: 4 } }));
  assert.equal(r.e.snapshot().error, 'authoring.stale-base');
  assert.equal(r.e.snapshot().context.capability.status, 'stale');
  r = await outcome((input) => ({ status: 'conflict', operationId: input.operationId, current: { modelId: 'other' } }));
  assert.equal(r.e.snapshot().save.status, 'unknown');
  r = await outcome((input) => ({ status: 'saved', operationId: 'wrong', model: input.model, revision: 5, reference: 'x' }));
  assert.equal(r.e.snapshot().save.status, 'unknown');
  let closed = 0;
  r = await outcome(
    (input) => {
      input.onDispatch();
      const model = { ...input.model, semanticHash: input.semanticHash };
      return { status: 'saved', operationId: input.operationId, model, revision: model.revision, reference: 'release-1', superseded: true };
    },
    {
      closeSave: async () => {
        closed++;
      },
    },
  );
  assert.equal(r.e.snapshot().save.status, 'saved');
  assert.equal(r.e.snapshot().dirty, false);
  assert.equal(r.e.snapshot().context.capability.status, 'stale');
  assert.equal(closed, 1);
  r = await outcome((input) => ({ status: 'saved', operationId: input.operationId, model: input.model, revision: 1, reference: '' }));
  assert.equal(r.e.snapshot().save.status, 'unknown');
  r = await outcome((input) => ({ status: 'held', operationId: input.operationId, reason: 'policy', dispatched: false }), { releasePrepared: async () => false });
  assert.equal(r.e.snapshot().save.reason, 'retention-blocked');
  assert.equal(r.e.snapshot().error, 'authoring.retention-blocked');
  r = await outcome((input) => ({ status: 'held', operationId: input.operationId, reason: 'policy', dispatched: false }), { releasePrepared: async () => true });
  assert.equal(r.e.snapshot().save.status, 'held');
  r = await outcome((input) => ({ status: 'unknown', operationId: input.operationId, reason: 'retention-blocked' }));
  assert.equal(r.e.snapshot().error, 'authoring.retention-blocked');
});

test('a save whose storage is not ready is retention blocked; lookup without a target is unavailable', async () => {
  const e = editor({
    storage: {
      getItem: async () => null,
      setItem: async () => {
        throw new Error('disk');
      },
      removeItem: async () => {},
    },
    save: async () => assert.fail('never dispatched'),
  });
  await e.save();
  assert.equal(e.snapshot().save.reason, 'retention-blocked');
  assert.equal(e.snapshot().error, 'authoring.storage-unavailable');
  const lookup = editor();
  await lookup.lookupSave();
  assert.equal(lookup.snapshot().error, 'authoring.lookup-unavailable');
});

test('lookup of a recovered unstarted target releases it, and a failing lookup reports unavailable', async () => {
  const saved = storage();
  const first = editor({ storage: saved.port });
  first.layout({ ...presentation, viewport: { x: 4, y: 4, zoom: 1 } });
  await settled();
  const draft = JSON.parse(saved.rows.get('drafts.workflow'));
  const target = { scopeKey: 'scope/workflow', operationId: 'op-9', hash: 'c'.repeat(64), presentation: '{}', sources: '[]' };
  saved.rows.set('drafts.workflow', JSON.stringify({ ...draft, saveTarget: target }));
  const failing = editor({
    storage: saved.port,
    lookupSave: async () => {
      throw new Error('network');
    },
  });
  await failing.recover();
  assert.equal(failing.snapshot().draftStatus, 'recoverable');
  await failing.lookupSave();
  assert.equal(failing.snapshot().error, 'authoring.lookup-unavailable');
  const pending = editor({ storage: saved.port, lookupSave: async (_s, operationId) => ({ status: 'pending', operationId }) });
  await pending.recover();
  await pending.lookupSave();
  assert.equal(pending.snapshot().save.status, 'pending');
  pending.cancel();
  assert.equal(pending.snapshot().save.status, 'unknown', 'cancel turns a pending save into an unknown one');
  assert.equal(pending.snapshot().error, 'authoring.cancelled');
});

test('simulation and inspection refuse unavailable ports and mismatched bindings', async () => {
  const none = editor();
  await none.simulate({}, 's');
  assert.equal(none.snapshot().error, 'authoring.simulation-unavailable');
  await none.inspect('x');
  assert.equal(none.snapshot().error, 'authoring.inspection-unavailable');
  const hash = semanticIdentity(workflowModel);
  const e = editor({
    simulate: async (input) => ({ semanticHash: input.semanticHash, scenarioRef: 'other', provenance: 'SIMULATED', trace: [] }),
    inspect: async (_scope, executionRef) => ({
      model: workflowModel,
      semanticHash: hash,
      modelRevision: workflowModel.revision,
      executionRef,
      observedAt: '2026-11-01T00:00:00Z',
      source: 'synthetic',
      events: [{ nodeId: 'ghost', state: 'done' }],
    }),
  });
  await e.simulate({}, 's');
  assert.equal(e.snapshot().simulation, null);
  assert.equal(e.snapshot().error, 'authoring.simulation-unavailable');
  await e.inspect('run-1');
  assert.equal(e.snapshot().inspection, null);
  assert.equal(e.snapshot().error, 'authoring.inspection-unavailable');
  const ok = editor({
    inspect: async (_scope, executionRef) => ({
      model: workflowModel,
      semanticHash: hash,
      modelRevision: workflowModel.revision,
      executionRef,
      observedAt: '2026-11-01T00:00:00Z',
      source: 'synthetic',
      events: [{ nodeId: 'reroute', state: 'done' }],
    }),
  });
  await ok.inspect('run-2');
  assert.equal(ok.snapshot().inspection.executionRef, 'run-2');
});

test('current authority refresh, mismatches, resolution choices and revocation', async () => {
  const none = editor();
  await none.refreshCurrent();
  assert.equal(none.snapshot().error, 'authoring.current-authority-unavailable');
  const wrong = editor({ current: async () => context({ scopeKey: 'other' }) });
  await wrong.refreshCurrent();
  assert.equal(wrong.snapshot().context.capability.status, 'unavailable');
  assert.equal(wrong.allowed('edit'), false);
  const newer = copy(workflowModel);
  newer.revision = 5;
  newer.baseRevision = 4;
  const advanced = editor({ current: async () => context({ serverRevision: 5, model: newer }) });
  await advanced.refreshCurrent();
  assert.equal(advanced.snapshot().context.capability.status, 'stale');
  assert.equal(advanced.resolveCurrent(false), true);
  assert.equal(advanced.snapshot().model.revision, 5);
  assert.equal(advanced.snapshot().current, null);
  const blocked = editor({ current: async () => context({ capability: { status: 'current', allowed: ['save'], offlineEditing: false } }) });
  await blocked.refreshCurrent();
  assert.equal(blocked.resolveCurrent(true), false);

  const saved = storage();
  const e = editor({ storage: saved.port });
  e.layout({ ...presentation, viewport: { x: 6, y: 6, zoom: 1 } });
  await settled();
  assert.ok(saved.rows.has('drafts.workflow'));
  e.revoke(true);
  await settled();
  assert.equal(saved.rows.has('drafts.workflow'), false);
  assert.equal(e.snapshot().model, null);
  assert.equal(e.snapshot().error, 'authoring.permission-unavailable');
  const failingWipe = editor({
    storage: {
      ...saved.port,
      removeItem: async () => {
        throw new Error('disk');
      },
    },
  });
  failingWipe.revoke(true);
  await settled();
  assert.equal(failingWipe.snapshot().error, 'authoring.storage-unavailable');
});

test('a stopped request says so, takes no authority away, and only a deadline counts as unavailable', async () => {
  const never = () => new Promise(() => {});
  const runs = {
    simulate: [(e) => e.simulate({}, 's'), 'authoring.simulation-unavailable'],
    inspect: [(e) => e.inspect('run-1'), 'authoring.inspection-unavailable'],
    current: [(e) => e.refreshCurrent(), 'authoring.current-authority-unavailable'],
  };
  for (const [port, [run, unavailable]] of Object.entries(runs)) {
    const stopped = editor({ [port]: never });
    const first = run(stopped);
    stopped.cancel();
    await first;
    assert.equal(stopped.snapshot().error, 'authoring.cancelled', port);
    assert.equal(stopped.snapshot().context.capability.status, 'current', port);

    const late = editor({ [port]: never, requestTimeoutMs: 10 });
    await run(late);
    assert.equal(late.snapshot().error, unavailable, port);
  }
  // A second request replaces the first; the first one's end is no news.
  const busy = editor({ current: never, inspect: never });
  const first = busy.refreshCurrent();
  const second = busy.inspect('run-1');
  await first;
  assert.equal(busy.snapshot().error, null);
  assert.equal(busy.snapshot().context.capability.status, 'current');
  busy.cancel();
  await second;
});

test('a simulation and an inspection that work clear the error of the one before', async () => {
  let up = false;
  const hash = semanticIdentity(workflowModel);
  const e = editor({
    simulate: async (input) => {
      if (!up) throw new Error('down');
      return { semanticHash: input.semanticHash, scenarioRef: input.scenarioRef, provenance: 'SIMULATED', trace: [] };
    },
    inspect: async (_scope, executionRef) => {
      if (!up) throw new Error('down');
      return { model: workflowModel, semanticHash: hash, modelRevision: workflowModel.revision, executionRef, observedAt: '2026-11-01T00:00:00Z', source: 'synthetic', events: [] };
    },
  });
  for (const run of [() => e.simulate({}, 's'), () => e.inspect('run-1')]) {
    up = false;
    await run();
    assert.match(e.snapshot().error, /unavailable/);
    up = true;
    await run();
    assert.equal(e.snapshot().error, null);
  }
});
