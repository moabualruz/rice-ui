import assert from 'node:assert/strict';
import { canonicalJson, validateWorkflowModel } from '@moabualruz/rice-flow-model';
import { test } from 'vitest';
import {
  fieldName,
  routesFor,
  semanticIdentity,
  WorkflowEditor,
  workflowArrayEntry,
  workflowChoices,
  workflowDiscriminator,
  workflowNumeric,
  workflowScalar,
} from '../src/workflow/index.ts';
import { graphPoint, NativeWorkflowInteraction, screenPoint, zoomAround } from '../src/workflow/interaction.ts';
import { workflowModel } from './fixtures/models.mjs';

const copy = (value) => JSON.parse(JSON.stringify(value)),
  context = () => ({
    scopeKey: 'synthetic-native-staff/model',
    namespace: 'protected.synthetic.native',
    serverRevision: 4,
    model: copy(workflowModel),
    sources: [],
    capability: { status: 'current', allowed: ['edit', 'save', 'simulate', 'inspect'], offlineEditing: false },
  }),
  ids = () => {
    let value = 0;
    return () => `00000000-0000-4000-8000-${String(++value).padStart(12, '0')}`;
  },
  settled = () => new Promise((resolve) => setImmediate(resolve));
// Changed-input resource-free model/interaction controls. No current role, native touch, device, hardware keyboard or AT proof.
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

test('native full-construct form transactions and routes have the exact canonical identity of equivalent shared web commands', () => {
  const native = new WorkflowEditor(context(), ids()),
    web = new WorkflowEditor(context(), ids()),
    adapter = new NativeWorkflowInteraction(native),
    when = { binding: 'caseId', op: 'eq', value: { type: 'string', value: 'synthetic' } };
  const forms = [
    ['end', { disposition: 'held' }],
    ['sequence', { steps: ['reroute', 'await-handover'] }],
    [
      'action',
      {
        operation: { id: 'matching.reroute', version: '1.1.0' },
        inputs: [{ name: 'caseId', type: 'string', source: { kind: 'input', input: 'caseId' } }],
        idempotencyBinding: 'caseId',
      },
    ],
    ['decision', { decision: copy(workflowModel.dependencies.decisionReleases[0]), facts: [] }],
    ['exclusive-choice', { branches: [{ id: 'synthetic-branch', when }] }],
    ['parallel', { branches: ['done', 'held'], maxConcurrency: 2 }],
    ['event-wait', { event: { id: 'case.received', version: '1.0.0' }, correlationBinding: 'caseId', deadline: { kind: 'duration', duration: 'PT10M' } }],
    ['timer', { deadline: { kind: 'duration', duration: 'PT10M' } }],
    ['repeat', { body: 'reroute', maxIterations: 3, exitWhen: when, deadline: { kind: 'duration', duration: 'PT10M' } }],
    ['subflow', { model: { modelId: 'synthetic.subflow', release: '1.0.0', semanticHash: 'a'.repeat(64) }, inputs: [], ownership: 'child-workflow' }],
    ['error-scope', { contains: ['reroute'], handles: ['unknown-effect'] }],
    ['compensation-scope', { operation: { id: 'matching.compensate', version: '1.0.0' }, compensates: 'reroute', inputs: [] }],
  ];
  for (const [kind, fields] of forms) {
    adapter.prepare(kind);
    const proposal = adapter.snapshot().proposal;
    assert.equal(web.mintId(), proposal.node.id);
    if (proposal.companion) assert.equal(web.mintId(), proposal.companion.id);
    const node = { ...proposal.node, ...fields },
      targets = Object.fromEntries(routesFor(node).map((route) => [route, route.startsWith('parallel-branch:') ? route.split(':')[1] : 'done'])),
      companionTargets = Object.fromEntries(proposal.companion ? routesFor(proposal.companion).map((route) => [route, 'done']) : []);
    adapter.proposal({ node, targets, companionTargets });
    assert.equal(adapter.applyProposal(), true, kind + ': ' + JSON.stringify(native.snapshot().diagnostics));
    if (proposal.companion)
      assert.equal(
        web.proposeGroup(
          [node, proposal.companion],
          [
            ...Object.entries(targets).map(([route, to]) => ({ from: node.id, route, to })),
            ...Object.entries(companionTargets).map(([route, to]) => ({ from: proposal.companion.id, route, to })),
          ],
        ),
        true,
      );
    else
      assert.equal(
        web.proposeNode(
          node,
          Object.entries(targets).map(([route, to]) => ({ route, to })),
        ),
        true,
      );
    assert.equal(canonicalJson(native.snapshot().model), canonicalJson(web.snapshot().model), kind);
    assert.equal(native.snapshot().semanticHash, web.snapshot().semanticHash);
  }
  for (const id of ['start', native.snapshot().model.nodes.find((node) => node.kind === 'join').id]) {
    adapter.inspect(id);
    assert.equal(adapter.applyProposal(), true);
    assert.equal(
      web.proposeNode(
        web.snapshot().model.nodes.find((node) => node.id === id),
        [],
      ),
      true,
    );
    assert.equal(native.snapshot().semanticHash, web.snapshot().semanticHash);
  }
  const sequence = native.snapshot().model.nodes.find((node) => node.kind === 'sequence');
  assert.equal(adapter.reorder(sequence.id, 'steps', ['await-handover', 'reroute']), true);
  web.reorder(sequence.id, 'steps', ['await-handover', 'reroute']);
  assert.equal(native.snapshot().semanticHash, web.snapshot().semanticHash);
  assert.equal(validateWorkflowModel(native.snapshot().model).status, 'valid');
  adapter.dispose();
});

test('pan, pinch transitions, move, cancellation and Back retain model identity and commit only presentation', () => {
  const editor = new WorkflowEditor(context(), ids()),
    adapter = new NativeWorkflowInteraction(editor),
    hash = editor.snapshot().semanticHash;
  adapter.mode('pan');
  assert.equal(adapter.begin([{ x: 10, y: 10 }]), true);
  adapter.update([{ x: 30, y: 40 }]);
  adapter.update([
    { x: 20, y: 30 },
    { x: 120, y: 30 },
  ]);
  adapter.update([
    { x: 10, y: 30 },
    { x: 210, y: 30 },
  ]);
  assert.equal(adapter.snapshot().viewport.zoom, 2);
  adapter.update([{ x: 10, y: 30 }]);
  adapter.update([{ x: 40, y: 50 }]);
  adapter.finish();
  assert.equal(editor.snapshot().semanticHash, hash);
  assert.equal(editor.snapshot().presentation.viewport.zoom, 2);
  const viewport = editor.snapshot().presentation.viewport,
    anchor = { x: 120, y: 80 };
  assert.deepEqual(graphPoint(anchor, zoomAround(viewport, anchor, 3)), graphPoint(anchor, viewport));
  adapter.mode('move');
  editor.select('reroute');
  const box = { x: 80, y: 40, width: 220, height: 112 },
    start = screenPoint({ x: 100, y: 60 }, viewport);
  assert.equal(adapter.begin([start], box), true);
  adapter.update([{ x: start.x + 80, y: start.y + 40 }]);
  adapter.finish();
  assert.deepEqual(editor.snapshot().presentation.positions.reroute, { x: 120, y: 60 });
  assert.equal(editor.snapshot().semanticHash, hash);
  const before = canonicalJson(editor.snapshot().presentation);
  adapter.mode('pan');
  adapter.begin([{ x: 0, y: 0 }]);
  adapter.update([{ x: 200, y: 200 }]);
  assert.equal(adapter.back(), true);
  assert.equal(canonicalJson(editor.snapshot().presentation), before);
  adapter.pane('inspector');
  assert.equal(adapter.back(), true);
  assert.equal(adapter.snapshot().pane, 'outline');
  adapter.dispose();
});

test('native incomplete Unicode input and metadata survive protected restart without applying stale or foreign proposals', async () => {
  const saved = storage(),
    editor = new WorkflowEditor(context(), ids(), { storage: saved.port }),
    adapter = new NativeWorkflowInteraction(editor);
  adapter.inspect('reroute');
  adapter.proposal({ node: { ...adapter.snapshot().proposal.node, idempotencyBinding: 'نص غير مكتمل' } });
  adapter.input('facts', '{"entered":"بقي النص"}');
  adapter.input('metadata', JSON.stringify({ inputs: workflowModel.inputs, dependencies: workflowModel.dependencies }));
  await settled();
  const resumedEditor = new WorkflowEditor(context(), ids(), { storage: saved.port }),
    resumed = new NativeWorkflowInteraction(resumedEditor);
  await resumed.recoverInput();
  assert.equal(resumed.snapshot().inputs.facts, '{"entered":"بقي النص"}');
  assert.ok(resumed.snapshot().recoverable);
  resumed.restoreInput();
  assert.equal(resumed.snapshot().proposal.node.idempotencyBinding, 'نص غير مكتمل');
  assert.equal(resumedEditor.snapshot().semanticHash, semanticIdentity(workflowModel));
  resumedEditor.proposeNode({ id: 'changed', kind: 'end', disposition: 'held' }, []);
  assert.equal(resumed.applyProposal(), false);
  assert.equal(resumed.snapshot().error, 'native.stale-proposal');
  assert.equal(resumed.applyMetadata(JSON.parse(resumed.snapshot().inputs.metadata)), false);
  assert.equal(resumed.snapshot().inputs.facts, '{"entered":"بقي النص"}');
  const foreign = new NativeWorkflowInteraction(new WorkflowEditor({ ...context(), scopeKey: 'different-principal' }, ids(), { storage: saved.port }));
  await foreign.recoverInput();
  assert.equal(foreign.snapshot().recoverable, null);
  assert.equal(foreign.snapshot().error, 'native.storage-unavailable');
  editor.revoke();
  assert.equal(adapter.snapshot().proposal, null);
  assert.deepEqual(adapter.snapshot().inputs, {});
  adapter.dispose();
  resumed.dispose();
  foreign.dispose();
});

test('the production shared inspector exposes null/signed/exact values and every finite input/reference discriminator', () => {
  assert.equal(workflowScalar('-', true), '-');
  assert.equal(workflowScalar('-7', true), -7);
  assert.equal(workflowScalar('9007199254740993', true), '9007199254740993');
  assert.equal(workflowScalar('PT10M', false), 'PT10M');
  assert.equal(workflowNumeric('value', { type: 'integer', value: '-' }), true);
  const literal = workflowDiscriminator({ type: 'integer', value: 7 }, 'type', 'null');
  assert.deepEqual(literal, { type: 'null' });
  assert.ok(workflowChoices('type', { type: 'integer', value: 7 }, ['inputs', 0, 'source', 'value', 'type']).includes('null'));
  const node = {
    ...workflowModel.nodes.find((node) => node.kind === 'action'),
    inputs: [
      { name: 'negative', type: 'integer', source: { kind: 'literal', value: { type: 'integer', value: workflowScalar('-7', true) } } },
      { name: 'explicitNull', type: 'string', source: { kind: 'literal', value: literal } },
    ],
  };
  const model = copy(workflowModel);
  model.nodes = model.nodes.map((previous) => (previous.id === node.id ? node : previous));
  assert.equal(validateWorkflowModel(model).status, 'valid');
  const input = workflowArrayEntry(['inputs'], 'model', {}),
    enumerated = workflowDiscriminator(input, 'type', 'enum');
  assert.deepEqual(enumerated.values, ['']);
  assert.equal('values' in workflowDiscriminator(enumerated, 'type', 'string'), false);
  assert.deepEqual(workflowDiscriminator({ kind: 'input', input: 'caseId' }, 'kind', 'node-output'), { kind: 'node-output', nodeId: '', output: '' });
  assert.deepEqual(workflowDiscriminator({ kind: 'duration', duration: 'PT10M' }, 'kind', 'fact-instant'), { kind: 'fact-instant', binding: '', sourceZone: '' });
  assert.match(fieldName(['inputs', 0, 'source', 'value'], { inputs: 'المدخلات' }), /^المدخلات \/ 1 \/ Source/);
  assert.equal(fieldName(['inputs', 0, 'source', 'value']), 'Inputs / 1 / Source / Value');
});

test('native connect, reconnect, delete and redirect are the shared editor transactions with one canonical identity and no edit without the edit right', () => {
  const native = new WorkflowEditor(context(), ids()),
    web = new WorkflowEditor(context(), ids()),
    adapter = new NativeWorkflowInteraction(native),
    model = () => native.snapshot().model;
  const same = () => {
    assert.equal(native.snapshot().semanticHash, web.snapshot().semanticHash);
    assert.equal(validateWorkflowModel(native.snapshot().model).status, 'valid');
  };
  // Re-route an existing route: the edge keeps its identity and only its target changes.
  assert.equal(adapter.connect('eligibility', 'outcome:deny', 'done'), true);
  assert.equal(web.connect('eligibility', 'done', 'outcome:deny'), true);
  same();
  assert.deepEqual(
    model().edges.find((edge) => edge.id === 'e3'),
    { id: 'e3', from: 'eligibility', to: 'done', kind: 'outcome', outcome: 'deny' },
  );
  // Explicit reconnect of one existing edge by identity.
  assert.equal(adapter.reconnect('e6', 'done'), true);
  const e6 = web.snapshot().model.edges.find((edge) => edge.id === 'e6');
  assert.equal(web.apply('Native reconnect route', [{ kind: 'edge.reconnect', edge: { ...e6, to: 'done' } }]), true);
  same();
  // Unknown identities and an invalid target change nothing.
  const before = native.snapshot().semanticHash;
  assert.equal(adapter.reconnect('missing-edge', 'done'), false);
  assert.equal(adapter.connect('missing-node', 'next', 'done'), false);
  assert.equal(adapter.reconnect('e6', 'missing-node'), false);
  assert.equal(native.snapshot().semanticHash, before);
  // A referenced node cannot be deleted alone; delete with an explicit redirect repairs every reference identically on both surfaces.
  assert.equal(adapter.remove('await-handover'), false);
  assert.equal(native.snapshot().semanticHash, before);
  assert.equal(adapter.remove('await-handover', 'done'), true);
  assert.equal(web.removeAndRedirect('await-handover', 'done'), true);
  same();
  assert.equal(
    model().nodes.some((node) => node.id === 'await-handover'),
    false,
  );
  assert.equal(
    model().edges.some((edge) => edge.to === 'await-handover' || edge.from === 'await-handover'),
    false,
  );
  // Without the edit right the native adapter is read-only for every structural control.
  const readOnly = new WorkflowEditor({ ...context(), capability: { status: 'current', allowed: ['inspect'], offlineEditing: false } }, ids()),
    guard = new NativeWorkflowInteraction(readOnly),
    locked = readOnly.snapshot().semanticHash;
  assert.equal(guard.connect('eligibility', 'outcome:deny', 'done'), false);
  assert.equal(guard.reconnect('e6', 'done'), false);
  assert.equal(guard.remove('await-handover', 'done'), false);
  assert.equal(readOnly.snapshot().semanticHash, locked);
  adapter.dispose();
  guard.dispose();
});
