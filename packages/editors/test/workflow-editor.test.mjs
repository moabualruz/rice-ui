import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { canonicalJson, sha256Hex, validateWorkflowModel } from '@moabualruz/rice-flow-model';
import { onTestFinished, test } from 'vitest';
import { constructKinds, routesFor, semanticDocument, semanticIdentity, validateAuthoring, WorkflowEditor } from '../src/workflow/index.ts';
import { workflowModel } from './fixtures/models.mjs';

// Resource-free owning model/command controls. These references are synthetic catalogue data, not current authority.
const copy = (value) => JSON.parse(JSON.stringify(value));
const base = () => copy(workflowModel);
const presentation = { positions: { reroute: { x: 80, y: 40 } }, labels: { reroute: 'Reroute' }, viewport: { x: 10, y: 20, zoom: 1 }, collapsed: [] };
const source = { resource: 'figma://synthetic/a13', revision: 'synthetic-version', sha256: 'a'.repeat(64), nodeIds: ['reroute'] };
const context = (overrides = {}) => ({
  scopeKey: 'demo/staff-control/model/recovery.missed-flight',
  namespace: 'protected.staff.workflow.control',
  serverRevision: 4,
  model: base(),
  presentation: copy(presentation),
  sources: [copy(source)],
  capability: { status: 'current', allowed: ['edit', 'save', 'simulate', 'inspect'], offlineEditing: true },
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
const editor = (ports = {}, ctx = context()) => new WorkflowEditor(ctx, randomUUID, ports);
const settled = () => new Promise((resolve) => setImmediate(resolve));
const admitted = (model) => {
  const result = validateAuthoring(model);
  assert.equal(result.status, 'valid', JSON.stringify(result.diagnostics));
  return result.model;
};

test('semantic identity retains every canonical field except semanticHash; presentation and selection stay separate', () => {
  const model = admitted(base()),
    expected = sha256Hex(canonicalJson(semanticDocument(model))),
    e = editor();
  assert.equal(semanticIdentity(model), expected);
  assert.equal(semanticIdentity({ ...model, semanticHash: 'b'.repeat(64) }), expected);
  assert.notEqual(semanticIdentity({ ...model, revision: 5 }), expected);
  assert.notEqual(semanticIdentity({ ...model, baseRevision: 4 }), expected);
  e.select('reroute');
  e.layout({ ...presentation, positions: { reroute: { x: 200, y: 180 } } });
  assert.equal(e.snapshot().semanticHash, expected);
  assert.equal(e.snapshot().dirty, true);
  assert.equal(validateAuthoring({ ...model, semanticHash: 'b'.repeat(64) }).status, 'invalid');
  assert.equal(validateAuthoring({ ...model, script: 'arbitrary executable source' }).status, 'invalid');
  const serialized = e.exportPackage(),
    roundtrip = editor();
  assert.equal(roundtrip.importModel(serialized), true);
  assert.equal(roundtrip.snapshot().semanticHash, expected);
  assert.deepEqual(roundtrip.snapshot().presentation, e.snapshot().presentation);
  assert.deepEqual(roundtrip.snapshot().sources, [source]);
  const corrupt = JSON.parse(serialized);
  corrupt.presentation.positions.reroute.x = 'invalid';
  assert.equal(roundtrip.importModel(JSON.stringify(corrupt)), false);
  assert.equal(roundtrip.snapshot().semanticHash, expected);
});

test('all twelve construct families admit their exact fields and routes, including the normal error-scope exit', () => {
  const model = base(),
    when = { binding: 'caseId', op: 'eq', value: { type: 'string', value: 'synthetic-case' } },
    additional = [
      { id: 'sequence', kind: 'sequence', steps: ['reroute', 'await-handover'] },
      { id: 'choice', kind: 'exclusive-choice', branches: [{ id: 'choice-a', when }] },
      { id: 'parallel', kind: 'parallel', branches: ['branch-a', 'branch-b'], maxConcurrency: 2 },
      { id: 'branch-a', kind: 'end', disposition: 'held' },
      { id: 'branch-b', kind: 'end', disposition: 'held' },
      { id: 'join', kind: 'join', parallel: 'parallel' },
      { id: 'event', kind: 'event-wait', event: { id: 'case.received', version: '1.0.0' }, correlationBinding: 'caseId', deadline: { kind: 'duration', duration: 'PT1M' } },
      { id: 'repeat', kind: 'repeat', body: 'reroute', maxIterations: 2, exitWhen: when, deadline: { kind: 'duration', duration: 'PT1M' } },
      { id: 'subflow', kind: 'subflow', model: { modelId: 'recovery.subflow', release: '1.0.0', semanticHash: 'c'.repeat(64) }, inputs: [], ownership: 'child-workflow' },
      { id: 'scope', kind: 'error-scope', contains: ['reroute'], handles: ['unknown-effect'] },
      { id: 'compensation', kind: 'compensation-scope', operation: { id: 'matching.compensate', version: '1.0.0' }, compensates: 'reroute', inputs: [] },
    ];
  model.nodes.push(...additional);
  for (const node of additional)
    for (const route of routesFor(node)) {
      const [kind, value] = route.split(':');
      model.edges.push({
        id: 'edge-' + node.id + '-' + kind + (value ?? ''),
        from: node.id,
        to: kind === 'parallel-branch' ? value : 'done',
        kind,
        ...(kind === 'branch' ? { branch: value } : {}),
      });
    }
  admitted(model);
  assert.deepEqual(new Set(model.nodes.map((node) => node.kind)), new Set(constructKinds));
  const missing = copy(model);
  missing.edges = missing.edges.filter((edge) => !(edge.from === 'scope' && edge.kind === 'next'));
  assert.equal(validateWorkflowModel(missing).status, 'valid', 'fixture is valid through the production shape before the PR23 route requirement');
  assert.equal(validateAuthoring(missing).status, 'invalid');
  const e = editor(),
    parallel = { id: 'new-parallel', kind: 'parallel', branches: ['done', 'held'], maxConcurrency: 2 },
    join = { id: 'new-join', kind: 'join', parallel: 'new-parallel' };
  assert.equal(
    e.proposeGroup(
      [parallel, join],
      [
        { from: parallel.id, route: 'parallel-branch:done', to: 'done' },
        { from: parallel.id, route: 'parallel-branch:held', to: 'held' },
        { from: join.id, route: 'next', to: 'done' },
        { from: join.id, route: 'error', to: 'held' },
      ],
    ),
    true,
  );
  admitted(e.snapshot().model);
});

test('grouped edits preserve semantic IDs, repair deletion references and undo/redo complete ordering transactions', () => {
  const e = editor();
  assert.equal(e.proposeNode({ id: 'sequence', kind: 'sequence', steps: ['reroute', 'await-handover'] }, [{ route: 'next', to: 'done' }]), true);
  assert.equal(e.reorder('sequence', 'steps', ['await-handover', 'reroute']), true);
  assert.deepEqual(e.snapshot().model.nodes.find((node) => node.id === 'sequence').steps, ['await-handover', 'reroute']);
  const revision = e.snapshot().model.revision;
  e.undo();
  assert.deepEqual(e.snapshot().model.nodes.find((node) => node.id === 'sequence').steps, ['reroute', 'await-handover']);
  assert.equal(e.snapshot().model.revision, revision + 1);
  e.redo();
  assert.deepEqual(e.snapshot().model.nodes.find((node) => node.id === 'sequence').steps, ['await-handover', 'reroute']);
  const original = e.snapshot().model.nodes.find((node) => node.id === 'reroute');
  assert.equal(e.proposeNode({ ...original, operation: { ...original.operation, version: '2.0.0' } }, []), false);
  assert.equal(e.snapshot().model.nodes.find((node) => node.id === 'reroute').operation.version, '1.0.0');
  const replacement = { ...original, id: 'action-new', operation: { ...original.operation, version: '2.0.0' } };
  assert.equal(e.replace('reroute', replacement), true);
  assert.equal(
    e.snapshot().model.nodes.some((node) => node.id === 'reroute'),
    false,
  );
  assert.equal(
    e
      .snapshot()
      .model.nodes.find((node) => node.id === 'sequence')
      .steps.includes('action-new'),
    true,
  );
  assert.equal(
    e.snapshot().model.edges.some((edge) => edge.from === 'reroute' || edge.to === 'reroute'),
    false,
  );
  const before = e.snapshot().semanticHash;
  assert.equal(e.remove('await-handover'), false);
  assert.equal(e.snapshot().semanticHash, before);
  assert.equal(e.removeAndRedirect('await-handover', 'done'), true);
  assert.equal(
    e.proposeNode(original, [
      { route: 'result', to: 'done' },
      { route: 'error', to: 'held' },
    ]),
    false,
    'retired node identity cannot be reused',
  );
  admitted(e.snapshot().model);
});

test('structural diff against a prior or previewed model reports every semantic difference and ignores presentation and selection', () => {
  const none = { added: [], removed: [], changed: [], edgesChanged: false, inputsChanged: false, dependenciesChanged: false },
    prior = admitted(base()),
    e = editor();
  assert.deepEqual(e.diff(prior), none);
  e.select('reroute');
  e.layout({ ...presentation, positions: { reroute: { x: 900, y: 900 } }, labels: { reroute: 'Moved' } });
  assert.deepEqual(e.diff(prior), none, 'layout, labels and selection are not semantic');
  assert.equal(e.proposeNode({ id: 'sequence', kind: 'sequence', steps: ['reroute', 'await-handover'] }, [{ route: 'next', to: 'done' }]), true);
  assert.deepEqual(e.diff(prior), { ...none, added: ['sequence'], edgesChanged: true }, 'a new construct and its route');
  const withSequence = e.snapshot().model;
  assert.equal(e.reorder('sequence', 'steps', ['await-handover', 'reroute']), true);
  assert.deepEqual(e.diff(withSequence), { ...none, changed: ['sequence'] }, 'explicit child order is semantic');
  assert.equal(e.removeAndRedirect('await-handover', 'done'), true);
  const removed = e.diff(withSequence);
  assert.deepEqual(removed.removed, ['await-handover']);
  assert.equal(removed.edgesChanged, true);
  assert.deepEqual(e.diff(e.snapshot().model), none, 'a model never differs from itself');
  const retyped = copy(prior);
  retyped.inputs = [...retyped.inputs, { name: 'priority', type: 'string', factPath: 'case.priority', required: false, nullable: true }];
  assert.equal(e.diff(retyped).inputsChanged, true);
  const repinned = copy(prior);
  repinned.dependencies = { ...repinned.dependencies, operationCatalog: { ...repinned.dependencies.operationCatalog, version: '9.9.9' } };
  assert.equal(e.diff(repinned).dependenciesChanged, true);
});

test('protected draft recovery retains exact model/layout/source proposals and rejects scope or metadata corruption', async () => {
  const saved = storage(),
    e = editor({ storage: saved.port });
  assert.equal(e.proposeNode({ id: 'local-end', kind: 'end', disposition: 'held' }, []), true);
  e.layout({ ...presentation, labels: { reroute: 'Retained input' } });
  await settled();
  const before = saved.rows.get(context().namespace);
  saved.rows.set(context().namespace, JSON.stringify({ ...JSON.parse(before), serverRevision: 3 }));
  const conflicting = editor({ storage: saved.port });
  const read = conflicting.recover();
  conflicting.layout({ ...presentation, labels: { reroute: 'New input' } });
  await read;
  assert.equal(conflicting.snapshot().draftStatus, 'conflict');
  await settled();
  assert.equal(conflicting.restoreRecovery(), false);
  assert.equal(conflicting.snapshot().presentation.labels.reroute, 'New input');
  assert.equal(JSON.parse(saved.rows.get(context().namespace)).serverRevision, 3);
  saved.rows.set(context().namespace, before);
  const restarted = editor({ storage: saved.port });
  await restarted.recover();
  assert.equal(restarted.snapshot().draftStatus, 'recoverable');
  assert.equal(restarted.restoreRecovery(), true);
  assert.equal(
    restarted.snapshot().model.nodes.some((node) => node.id === 'local-end'),
    true,
  );
  assert.equal(restarted.snapshot().presentation.labels.reroute, 'Retained input');
  assert.deepEqual(restarted.snapshot().sources, [source]);
  await settled();
  const foreign = editor({ storage: saved.port }, context({ scopeKey: 'different-principal' }));
  await foreign.recover();
  assert.equal(foreign.snapshot().recovery, null);
  assert.equal(foreign.snapshot().error, 'authoring.invalid-private-draft');
  const corrupt = JSON.parse(saved.rows.get(context().namespace));
  corrupt.sources[0].sha256 = 'invalid';
  saved.rows.set(context().namespace, JSON.stringify(corrupt));
  const rejected = editor({ storage: saved.port });
  await rejected.recover();
  assert.equal(rejected.snapshot().recovery, null);
  assert.equal(rejected.snapshot().error, 'authoring.invalid-private-draft');
});

test('held-inputs before dispatch stays held, preserves edits and creates no recovery lookup target', async () => {
  const saved = storage();
  let held = true,
    dispatches = 0,
    lookups = 0;
  const e = editor({
    storage: saved.port,
    save: async (input) => {
      if (held) return { status: 'held', operationId: input.operationId, reason: 'held-inputs', dispatched: false };
      dispatches++;
      return { status: 'unknown', operationId: input.operationId };
    },
    lookupSave: async () => {
      lookups++;
      throw Error('not dispatched');
    },
  });
  e.layout({ ...presentation, viewport: { x: 55, y: 0, zoom: 1 } });
  const before = copy(e.snapshot().model);
  await e.save();
  await settled();
  assert.equal(e.snapshot().save.status, 'held');
  assert.equal(e.snapshot().save.dispatched, false);
  assert.equal(e.snapshot().dirty, true);
  assert.deepEqual(e.snapshot().model, before);
  assert.equal(dispatches, 0);
  assert.equal(e.allowed('save'), true);
  assert.equal(JSON.parse(saved.rows.get(context().namespace)).saveTarget, null);
  await e.lookupSave();
  assert.equal(lookups, 0);
  const restarted = editor({ storage: saved.port });
  await restarted.recover();
  assert.equal(restarted.snapshot().save, null);
  held = false;
  await e.save();
  assert.equal(dispatches, 1);
  assert.equal(e.snapshot().save.status, 'unknown');
  assert.equal(e.allowed('save'), false);
});
for (const immediateRetry of [false, true])
  test('cancelling a workflow save during private persistence fences that invocation, immediate retry: ' + immediateRetry, async () => {
    const saved = storage();
    let releaseWrite, writeStarted;
    const delayed = new Promise((resolve) => {
        releaseWrite = resolve;
      }),
      started = new Promise((resolve) => {
        writeStarted = resolve;
      }),
      dispatches = [];
    let first = true;
    let observedSignal;
    const e = editor({
      storage: {
        ...saved.port,
        setItem: async (key, value, signal) => {
          observedSignal = signal;
          if (first) {
            first = false;
            writeStarted();
            await delayed;
          }
          await saved.port.setItem(key, value);
        },
      },
      lookupSave: async () => assert.fail('undispatched preparation must not query a remote operation'),
      save: async (input) => {
        input.onDispatch();
        dispatches.push(input.operationId);
        return { status: 'unknown', operationId: input.operationId };
      },
    });
    const cancelled = e.save();
    await started;
    const cancelledId = e.snapshot().save.operationId;
    e.cancel();
    assert.equal(e.snapshot().save.status, 'unknown');
    assert.equal(e.allowed('save'), false);
    if (immediateRetry) {
      await e.save();
      assert.equal(e.snapshot().save.operationId, cancelledId);
      assert.deepEqual(dispatches, []);
    }
    await cancelled;
    assert.equal(observedSignal.aborted, true);
    assert.equal(e.snapshot().save.reason, 'preparation-cancelled');
    assert.equal(e.snapshot().save.status, 'unknown');
    releaseWrite();
    await settled();
    await e.lookupSave();
    assert.deepEqual(dispatches, []);
    assert.equal(e.snapshot().save.status, 'held');
    assert.equal(JSON.parse(saved.rows.get(context().namespace)).saveTarget, null);
    const later = e.save(),
      laterId = e.snapshot().save.operationId;
    assert.notEqual(laterId, cancelledId);
    await later;
    await settled();
    assert.deepEqual(dispatches, [laterId]);
    assert.equal(e.snapshot().save.operationId, laterId);
    assert.equal(e.snapshot().save.status, 'unknown');
    assert.equal(JSON.parse(saved.rows.get(context().namespace)).saveTarget.operationId, laterId);
  });
test('cancelled workflow retains its original target until protected undispatched closure and fences delayed callbacks', async () => {
  const inputs = [],
    dispatches = [],
    saved = storage();
  let lookedUp;
  const e = editor({
    storage: saved.port,
    save: async (input) => {
      inputs.push(input);
      if (inputs.length === 1) return new Promise(() => {});
      input.onDispatch();
      dispatches.push(input.operationId);
      return { status: 'unknown', operationId: input.operationId };
    },
    lookupSave: async (_scope, id) => {
      lookedUp = id;
      return inputs.length === 1 ? { status: 'held', operationId: id, reason: 'released-undispatched', dispatched: false } : { status: 'pending', operationId: id };
    },
  });
  const cancelled = e.save();
  await settled();
  e.cancel();
  await cancelled;
  assert.equal(e.snapshot().save.status, 'unknown');
  await e.save();
  assert.equal(inputs.length, 1);
  assert.throws(() => inputs[0].onDispatch(), /cancelled/);
  await e.lookupSave();
  assert.equal(lookedUp, inputs[0].operationId);
  assert.equal(e.snapshot().save.status, 'held');
  await e.save();
  await e.lookupSave();
  assert.deepEqual(dispatches, [inputs[1].operationId]);
  assert.equal(lookedUp, inputs[1].operationId);
  assert.equal(e.snapshot().save.status, 'pending');
});
for (const status of ['pending', 'unknown'])
  test('cancelling a dispatched workflow save retains its ' + status + ' lookup target', async () => {
    const saved = storage();
    let original, lookedUp;
    const e = editor({
      storage: saved.port,
      save: async (input) => {
        input.onDispatch();
        original = input;
        return { status, operationId: input.operationId };
      },
      lookupSave: async (_scope, id) => {
        lookedUp = id;
        return { status: 'saved', operationId: id, model: original.model, revision: original.model.revision, reference: 'synthetic.cancel-readback' };
      },
    });
    await e.save();
    e.cancel();
    assert.equal(e.allowed('save'), false);
    await e.lookupSave();
    assert.equal(lookedUp, original.operationId);
    assert.equal(e.snapshot().save.status, 'saved');
    assert.equal(e.allowed('save'), true);
  });
test('one save deadline includes an earlier queued draft and never starts a late save port', { timeout: 2000 }, async () => {
  const saved = storage();
  let release,
    started,
    ports = 0;
  const blocked = new Promise((resolve) => {
      release = resolve;
    }),
    entered = new Promise((resolve) => {
      started = resolve;
    });
  let first = true;
  const e = editor({
    requestTimeoutMs: 10,
    storage: {
      ...saved.port,
      setItem: async (key, value, signal) => {
        if (first) {
          first = false;
          started();
          await blocked;
        }
        assert(!signal?.aborted);
        await saved.port.setItem(key, value);
      },
    },
    save: async () => {
      ports++;
      assert.fail('aborted preparation must never enter the save port');
    },
    lookupSave: async () => assert.fail('no dispatched original'),
  });
  e.layout({ ...presentation, viewport: { x: 25, y: 0, zoom: 1 } });
  await entered;
  await e.save();
  assert.equal(ports, 0);
  assert.equal(e.snapshot().save.status, 'unknown');
  assert.equal(e.snapshot().save.reason, 'preparation-cancelled');
  assert.equal(e.snapshot().error, 'authoring.cancelled');
  release();
  await e.lookupSave();
  assert.equal(e.snapshot().save.status, 'held');
  assert.equal(e.allowed('save'), true);
  assert.equal(ports, 0);
  assert.equal(JSON.parse(saved.rows.get(context().namespace)).saveTarget, null);
});
test('undispatched release shares the save deadline and an expired release cannot publish held', { timeout: 2000 }, async () => {
  const saved = storage();
  let release,
    releaseSignal,
    calls = 0;
  const e = editor({
    requestTimeoutMs: 10,
    storage: saved.port,
    save: async (input) => {
      calls++;
      return { status: 'held', operationId: input.operationId, reason: 'held-inputs', dispatched: false };
    },
    releasePrepared: async (_scope, _id, signal) => {
      releaseSignal = signal;
      return new Promise((resolve) => {
        release = resolve;
      });
    },
    lookupSave: async () => assert.fail('pre-dispatch release belongs to the protected owner'),
  });
  await e.save();
  assert.equal(releaseSignal.aborted, true);
  assert.equal(e.snapshot().save.status, 'unknown');
  assert.equal(e.snapshot().save.reason, 'preparation-cancelled');
  release(true);
  await settled();
  assert.equal(e.snapshot().save.status, 'unknown');
  assert.equal(calls, 1);
});
test('a returned unknown is not reclassified as undispatched when final persistence expires', { timeout: 2000 }, async () => {
  const saved = storage();
  let writes = 0,
    release,
    lookups = 0;
  const blocked = new Promise((resolve) => {
    release = resolve;
  });
  onTestFinished(() => release());
  const e = editor({
    requestTimeoutMs: 10,
    storage: {
      ...saved.port,
      setItem: async (key, value) => {
        if (++writes === 2) await blocked;
        await saved.port.setItem(key, value);
      },
    },
    save: async (input) => ({ status: 'unknown', operationId: input.operationId }),
    lookupSave: async (_scope, operationId) => {
      lookups++;
      return { status: 'pending', operationId };
    },
  });
  await e.save();
  assert.equal(e.snapshot().save.status, 'unknown');
  assert.notEqual(e.snapshot().save.reason, 'preparation-cancelled');
  assert.equal(e.snapshot().error, 'authoring.save-unknown');
  release();
  await settled();
  await e.lookupSave();
  assert.equal(lookups, 1);
  assert.equal(e.snapshot().save.status, 'pending');
});
test('workflow timeout after entering the save owner retains recovery even before the dispatch callback', async () => {
  for (const dispatch of [false, true]) {
    const saved = storage(),
      e = editor({
        storage: saved.port,
        requestTimeoutMs: 10,
        save: async (input) => {
          if (dispatch) input.onDispatch?.();
          return new Promise(() => {});
        },
      });
    await e.save();
    await settled();
    assert.equal(e.snapshot().save.status, 'unknown');
    assert.equal(e.allowed('save'), false);
    assert.equal(JSON.parse(saved.rows.get(context().namespace)).saveTarget.operationId, e.snapshot().save.operationId);
  }
});
test('unknown save uses its original operation after restart; late readback cannot discard newer presentation', async () => {
  const saved = storage();
  let original,
    posts = 0,
    releaseLookup;
  const ports = {
    storage: saved.port,
    save: async (input) => {
      original = copy(input);
      posts++;
      return { status: 'unknown', operationId: input.operationId };
    },
    lookupSave: async (_scope, operationId) => {
      assert.equal(operationId, original.operationId);
      return new Promise((resolve) => {
        releaseLookup = resolve;
      });
    },
  };
  const e = editor(ports);
  await e.save();
  await settled();
  assert.equal(posts, 1);
  assert.equal(e.snapshot().save.status, 'unknown');
  assert.equal(e.allowed('save'), false);
  const restarted = editor(ports);
  await restarted.recover();
  assert.equal(restarted.snapshot().save.operationId, original.operationId);
  assert.equal(restarted.allowed('save'), false);
  const lookup = restarted.lookupSave();
  await settled();
  restarted.layout({ ...presentation, labels: { reroute: 'Newer local proposal' } });
  releaseLookup({ status: 'saved', operationId: original.operationId, model: original.model, revision: original.model.revision, reference: 'synthetic-save-receipt' });
  await lookup;
  assert.equal(restarted.snapshot().dirty, true);
  assert.equal(restarted.snapshot().presentation.labels.reroute, 'Newer local proposal');
  assert.equal(posts, 1);
  const lookupAgain = restarted.lookupSave();
  await settled();
  releaseLookup({ status: 'saved', operationId: original.operationId, model: original.model, revision: original.model.revision, reference: 'synthetic-save-receipt' });
  await lookupAgain;
  assert.equal(restarted.snapshot().save.status, 'saved');
  assert.equal(restarted.snapshot().dirty, true);
  assert.equal(posts, 1);
});

test('current authority, bounded cancellation and pinned simulation/inspection do not invent publication or runtime state', async () => {
  const missing = new WorkflowEditor(null, randomUUID);
  assert.equal(missing.allowed('edit'), false);
  assert.equal(await missing.save(), null);
  let current = context({ model: { ...base(), revision: 5, baseRevision: 4 }, serverRevision: 5 }),
    simulationRelease;
  const e = editor({
    storage: storage().port,
    current: async () => current,
    requestTimeoutMs: 20,
    save: async (input) => {
      input.onDispatch?.();
      return new Promise(() => {});
    },
    simulate: async (input) =>
      new Promise((resolve) => {
        simulationRelease = () =>
          resolve({ semanticHash: input.semanticHash, scenarioRef: input.scenarioRef, provenance: 'SIMULATED', trace: [{ nodeId: 'reroute', state: 'synthetic-result' }] });
      }),
    inspect: async (_scope, executionRef) => ({
      model: base(),
      semanticHash: semanticIdentity(base()),
      modelRevision: 4,
      executionRef,
      observedAt: '2026-10-14T12:00:00.000Z',
      source: 'synthetic-journal',
      events: [{ nodeId: 'foreign-node', state: 'completed' }],
    }),
  });
  await e.refreshCurrent();
  assert.equal(e.allowed('save'), false);
  assert.equal(e.resolveCurrent(true), true);
  assert.equal(e.snapshot().model.baseRevision, 5);
  assert.equal(e.allowed('save'), true);
  await e.save();
  assert.equal(e.snapshot().save.status, 'unknown');
  assert.equal(e.snapshot().error, 'authoring.save-unknown');
  const simulation = e.simulate({}, 'synthetic-scenario');
  await settled();
  e.layout({ ...presentation, labels: { reroute: 'Changed while awaiting' } });
  simulationRelease();
  await simulation;
  assert.equal(e.snapshot().simulation, null);
  await e.inspect('synthetic-execution');
  assert.equal(e.snapshot().inspection, null);
  assert.equal(e.snapshot().error, 'authoring.inspection-unavailable');
  current = { ...current, capability: { status: 'unavailable', allowed: [], offlineEditing: false } };
  await e.refreshCurrent();
  assert.equal(e.allowed('edit'), false);
  e.revoke();
  assert.equal(e.snapshot().model, null);
  assert.equal(e.snapshot().sources.length, 0);
});
test('workflow save deadline restarts at dispatch: slow protected preparation cannot expire an answered save', async () => {
  const budget = 1000,
    wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    saved = storage();
  let posts = 0;
  const e = editor({
    storage: saved.port,
    requestTimeoutMs: budget,
    save: async (input) => {
      await wait(budget * 0.6);
      input.onDispatch();
      posts++;
      await wait(budget * 0.6);
      return { status: 'saved', operationId: input.operationId, model: input.model, revision: input.model.revision, reference: 'synthetic-save-receipt' };
    },
  });
  await e.save();
  assert.equal(posts, 1);
  assert.equal(e.snapshot().save.status, 'saved');
  assert.equal(e.snapshot().error, null);
});

test('semantic undo and redo retain independent layout edits and restore a returning node', async () => {
  const e = editor({
    storage: storage().port,
    save: async (input) => {
      input.onDispatch();
      return { status: 'saved', operationId: input.operationId, model: input.model, revision: input.model.revision, reference: 'receipt' };
    },
  });
  assert.equal(e.proposeNode({ id: 'sequence', kind: 'sequence', steps: ['reroute', 'await-handover'] }, [{ route: 'next', to: 'done' }]), true);
  const moved = {
    positions: { reroute: { x: 200, y: 180 }, sequence: { x: 60, y: 90 } },
    labels: { sequence: 'Group' },
    collapsed: ['sequence'],
    viewport: { x: 25, y: 45, zoom: 2 },
  };
  e.layout(moved);
  await e.save();
  assert.equal(e.snapshot().save.status, 'saved');
  e.undo();
  assert.deepEqual(e.snapshot().presentation, { positions: { reroute: moved.positions.reroute }, labels: {}, collapsed: [], viewport: moved.viewport });
  const latest = { x: 270, y: 160 };
  e.layout({ ...e.snapshot().presentation, positions: { reroute: latest } });
  e.redo();
  assert.deepEqual(e.snapshot().presentation, { ...moved, positions: { ...moved.positions, reroute: latest } });
});

test('semantic history reverses an imported move until a later edit moves the same node', () => {
  const e = editor(),
    imported = JSON.parse(e.exportPackage());
  imported.presentation.positions.reroute = { x: 100, y: 90 };
  assert.equal(e.importModel(JSON.stringify(imported)), true);
  e.layout({ ...imported.presentation, labels: {} });
  e.undo();
  assert.deepEqual(e.snapshot().presentation, { ...presentation, labels: {} });
  e.redo();
  assert.deepEqual(e.snapshot().presentation, { ...imported.presentation, labels: {} });
  const latest = { ...e.snapshot().presentation, positions: { reroute: { x: 300, y: 400 } } };
  e.layout(latest);
  e.undo();
  assert.deepEqual(e.snapshot().presentation, latest);
  e.redo();
  assert.deepEqual(e.snapshot().presentation, latest);
});

test('layout history respects nodes removed and restored by semantic history', () => {
  const e = editor();
  assert.equal(e.proposeNode({ id: 'sequence', kind: 'sequence', steps: ['reroute', 'await-handover'] }, [{ route: 'next', to: 'done' }]), true);
  const positioned = { ...presentation, positions: { ...presentation.positions, sequence: { x: 60, y: 90 } } };
  e.layout(positioned);
  const zoomed = { ...positioned, viewport: { x: 0, y: 0, zoom: 2 } };
  e.layout(zoomed);
  e.undo();
  e.undoLayout();
  assert.deepEqual(e.snapshot().presentation, presentation);
  e.redo();
  assert.deepEqual(e.snapshot().presentation, positioned);
  e.redoLayout();
  assert.deepEqual(e.snapshot().presentation, zoomed);
});
