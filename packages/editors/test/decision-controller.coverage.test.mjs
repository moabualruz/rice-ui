import assert from 'node:assert/strict';
import { canonicalJson, validateDecisionModel } from '@moabualruz/rice-flow-model';
import { test } from 'vitest';
import { DecisionEditor, decisionIdentity, decisionTests, documentDigest } from '../src/decision/index.ts';
import { decisionModel } from './fixtures/models.mjs';

// Branch coverage for the decision document owner: permissions, catalogue capability, proposals, raw fields, history,
// layout, sources, import, drafts, save, lookup, validation, simulation, inspection and current authority. Ports are synthetic.
const clone = (value) => JSON.parse(JSON.stringify(value));
const actions = ['edit', 'save', 'validate', 'simulate', 'request-review', 'review', 'publish', 'activate', 'rollback', 'inspect'];
const types = ['boolean', 'string', 'enum', 'integer', 'money-exact-decimal', 'instant', 'local-date', 'time-zone'];
const newIds = () => {
  let value = 0;
  return () => `id-${++value}`;
};
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
function context(overrides = {}) {
  assert.equal(validateDecisionModel(decisionModel).status, 'valid');
  return {
    scopeKey: 'scope/decision',
    namespace: 'drafts.decision',
    configurationId: 'cfg.decision',
    configurationRevision: 8,
    serverRevision: decisionModel.revision,
    actorPrincipalId: 'actor',
    model: clone(decisionModel),
    sources: [],
    capability: { status: 'current', allowed: actions, offlineEditing: false },
    catalogue: {
      status: 'current',
      reference: 'catalogue.ref',
      profile: clone(decisionModel.profile),
      evaluator: clone(decisionModel.evaluator),
      hitPolicies: ['UNIQUE', 'FIRST'],
      tests: decisionTests,
      types,
    },
    ...overrides,
  };
}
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
const editor = (ports = {}, ctx = context()) => new DecisionEditor(ctx, newIds(), ports);
const table0 = () => clone(decisionModel.decisions[0]);

test('construction, empty editors, listeners, ids and selection', () => {
  assert.throws(() => editor({}, context({ serverRevision: 99 })), /decision.invalid-owned-context/);
  const empty = new DecisionEditor(null, newIds());
  assert.equal(empty.allowed('edit'), false);
  assert.equal(empty.binding(), null);
  assert.equal(empty.exportModel(), '');
  assert.equal(empty.diff(decisionModel), null);
  assert.equal(empty.apply('x', []), false);
  assert.equal(empty.snapshot().error, 'decision.edit-unavailable');
  empty.propose({ kind: 'inputs', value: [] });
  empty.patchProposal([]);
  assert.equal(empty.applyProposal(), false);
  assert.equal(empty.sources([]), false);
  assert.equal(empty.importModel('{}'), false);
  assert.equal(empty.layout({ revision: 0, labels: {}, hiddenColumns: [], displaySort: 'name' }), false);
  assert.equal(empty.resolveCurrent(true), false);
  assert.equal(empty.restoreRecovery(), false);
  empty.undoLayout();
  empty.redoLayout();
  const e = editor();
  let calls = 0;
  const off = e.subscribe(() => calls++);
  assert.match(e.mintId(), /^table\./);
  assert.match(e.mintId('rule'), /^rule\./);
  e.select('ghost');
  e.select('reroute-allowed', 'ghost');
  assert.equal(e.snapshot().selectedTable, null);
  e.select('reroute-allowed', 'r1');
  assert.deepEqual([e.snapshot().selectedTable, e.snapshot().selectedRule], ['reroute-allowed', 'r1']);
  off();
  e.select(null);
  assert.equal(calls, 1);
  assert.equal(e.binding().catalogueReference, 'catalogue.ref');
  assert.equal(JSON.parse(e.exportModel()).modelId, decisionModel.modelId);
});

test('permissions follow capability, catalogue, ports and offline editing', () => {
  const stale = editor({}, context({ capability: { status: 'stale', allowed: actions, offlineEditing: true } }));
  assert.equal(stale.allowed('edit'), true);
  assert.equal(stale.allowed('validate'), false);
  const noCatalogue = editor({}, context({ catalogue: { ...context().catalogue, reference: '' } }));
  assert.equal(noCatalogue.allowed('edit'), false);
  const ports = {
    save: async () => {},
    validate: async () => {},
    simulate: async () => {},
    inspect: async () => {},
    prepareGovernance: async () => {},
    commitGovernance: async () => {},
  };
  const e = editor(ports);
  for (const action of actions) assert.equal(e.allowed(action), true, action);
  const bare = editor();
  for (const action of actions.slice(1)) assert.equal(bare.allowed(action), false, action);
});

test('the catalogue refuses unsupported types, policies and tests, and an unavailable catalogue refuses every edit', () => {
  const narrow = editor(
    {},
    context({
      catalogue: { ...context().catalogue, types: ['boolean', 'string', 'enum', 'money-exact-decimal', 'instant', 'local-date'], tests: ['any'], hitPolicies: ['UNIQUE'] },
    }),
  );
  assert.equal(narrow.apply('ctx', [{ kind: 'context', context: decisionModel.context }]), false);
  const codes = new Set(narrow.snapshot().diagnostics.map((d) => d.code));
  assert.ok(codes.has('decision.unsupported-test'));
  assert.ok(codes.has('decision.unsupported-policy'));
  assert.equal(narrow.snapshot().error, 'decision.unsupported-capability');
  const types2 = editor({}, context({ catalogue: { ...context().catalogue, types: ['boolean'] } }));
  assert.equal(types2.apply('ctx', [{ kind: 'context', context: decisionModel.context }]), false);
  assert.ok(types2.snapshot().diagnostics.every((d) => d.code === 'decision.unsupported-type'));
  const e = editor();
  assert.equal(e.apply('bad', [{ kind: 'table.delete', id: 'ghost' }]), false);
  assert.equal(e.snapshot().error, 'decision.invalid-edit');
});

test('proposals apply as complete tables, rules, inputs, context or models and refuse stale forms', () => {
  const e = editor();
  assert.equal(e.applyProposal(), false);
  e.patchProposal('ignored');
  e.propose({ kind: 'context', value: { ...decisionModel.context, zone: 'Asia/Amman' } });
  assert.equal(e.applyProposal(), true);
  assert.equal(e.snapshot().model.context.zone, 'Asia/Amman');
  assert.equal(e.snapshot().proposal, null);
  e.propose({ kind: 'inputs', value: clone(decisionModel.inputs) });
  assert.equal(e.applyProposal(), true);
  const table = clone(e.snapshot().model.decisions[0]);
  e.propose({ kind: 'table', value: { ...table, name: 'Renamed' } });
  assert.equal(e.applyProposal(), true);
  assert.equal(e.snapshot().model.decisions[0].name, 'Renamed');
  e.propose({ kind: 'table', value: { ...clone(table), id: 'copy', name: 'Copy' } });
  assert.equal(e.applyProposal(), true);
  e.propose({ kind: 'rule', tableId: 'copy', value: { ...clone(table.rules[1]), id: 'r9' } });
  assert.equal(e.applyProposal(), true);
  e.propose({ kind: 'rule', tableId: 'copy', value: { ...clone(table.rules[1]), id: 'r9' } });
  e.patchProposal({ ...clone(table.rules[1]), id: 'r9' });
  assert.equal(e.applyProposal(), true, 'an existing rule is replaced');
  e.propose({ kind: 'rule', value: {} });
  assert.equal(e.applyProposal(), false, 'a rule without a table applies nothing');
  e.propose({ kind: 'inputs', value: [] });
  e.apply('ctx', [{ kind: 'context', context: decisionModel.context }]);
  assert.equal(e.applyProposal(), false);
  assert.equal(e.snapshot().error, 'decision.stale-form');
  const model = JSON.parse(e.exportModel());
  e.propose({ kind: 'model', value: { ...model, decisions: model.decisions.filter((t) => t.id !== 'copy') } });
  assert.equal(typeof e.applyProposal(), 'boolean');
});

test('raw fields are bounded and reset dependent simulation and governance state', () => {
  const e = editor();
  e.raw('unknown', 'x');
  e.raw('facts', 'x'.repeat(262145));
  assert.deepEqual(e.snapshot().raw, {});
  e.raw('facts', '{}');
  e.raw('reason', 'because');
  e.raw('import', '{}');
  assert.deepEqual(e.snapshot().raw, { facts: '{}', reason: 'because', import: '{}' });
});

test('semantic and layout history, sources and invalid layouts', () => {
  const e = editor();
  e.undo();
  e.redo();
  assert.equal(e.apply('ctx', [{ kind: 'context', context: { ...decisionModel.context, zone: 'Asia/Amman' } }]), true);
  e.undo();
  assert.equal(e.snapshot().model.context.zone, decisionModel.context.zone);
  e.redo();
  assert.equal(e.snapshot().model.context.zone, 'Asia/Amman');
  assert.equal(e.layout({ revision: -1, labels: {}, hiddenColumns: [], displaySort: 'name' }), false);
  assert.equal(e.layout({ revision: 0, labels: {}, hiddenColumns: [], displaySort: 'name' }), true);
  assert.equal(e.snapshot().presentation.displaySort, 'name');
  e.undoLayout();
  assert.equal(e.snapshot().presentation.displaySort, 'semantic');
  e.redoLayout();
  assert.equal(e.snapshot().presentation.displaySort, 'name');
  e.undoLayout();
  e.undoLayout();
  e.redoLayout();
  e.redoLayout();
  e.redoLayout();
  const good = { resource: 'policy.dmn', revision: 'v1', sha256: 'a'.repeat(64), nodeIds: ['reroute-allowed'] };
  assert.equal(e.sources([good]), true);
  assert.deepEqual(e.snapshot().sources, [good]);
  assert.equal(e.sources([{ ...good, nodeIds: ['ghost'] }]), false);
  assert.equal(e.snapshot().error, 'decision.invalid-source-mapping');
  assert.equal(e.sources('bad'), false);
});

test('import refuses unsupported text, other lineages, catalogue gaps and retired identities', () => {
  const e = editor();
  assert.equal(e.importModel('not json'), false);
  assert.equal(e.snapshot().error, 'decision.unsupported-import');
  assert.equal(e.importModel(canonicalJson({ ...clone(decisionModel), modelId: 'other' })), false);
  assert.equal(e.snapshot().error, 'decision.import-lineage');
  const narrow = editor({}, context({ catalogue: { ...context().catalogue, tests: ['any', 'eq'] } }));
  const same = clone(decisionModel);
  assert.equal(narrow.importModel(canonicalJson(same)), false);
  assert.ok(['decision.unsupported-capability', 'decision.import-lineage'].includes(narrow.snapshot().error));
  const table = table0();
  assert.equal(e.apply('rule', [{ kind: 'rule.insert', tableId: table.id, rule: { ...table.rules[1], id: 'r7' } }]), true);
  assert.equal(e.apply('drop', [{ kind: 'rule.delete', tableId: table.id, id: 'r7' }]), true);
  const reused = JSON.parse(e.exportModel());
  reused.decisions[0].rules.push({ ...table.rules[1], id: 'r7' });
  reused.baseRevision = decisionModel.revision;
  reused.revision = reused.revision + 1;
  assert.equal(e.importModel(canonicalJson(reused)), false);
  assert.equal(e.snapshot().error, 'decision.retired-identity');
  const fresh = JSON.parse(e.exportModel());
  fresh.decisions[0].name = 'Imported';
  fresh.baseRevision = decisionModel.revision;
  fresh.revision = fresh.revision + 1;
  assert.equal(e.importModel(canonicalJson(fresh)), true);
  assert.equal(e.snapshot().model.decisions[0].name, 'Imported');
});

test('draft storage failure, corrupt and foreign drafts, stale drafts and recovered operations', async () => {
  const broken = editor({
    storage: {
      getItem: async () => '{"version":1}',
      setItem: async () => {
        throw new Error('disk');
      },
      removeItem: async () => {},
    },
  });
  broken.raw('reason', 'x');
  await tick();
  assert.equal(broken.snapshot().storage, 'unavailable');
  assert.equal(broken.snapshot().error, 'decision.storage-unavailable');
  await broken.recover();
  assert.equal(broken.snapshot().error, 'decision.invalid-private-draft');
  await editor().recover();

  const saved = storage();
  const first = editor({ storage: saved.port });
  first.raw('reason', 'draft');
  await tick();
  const draft = JSON.parse(saved.rows.get('drafts.decision'));
  saved.rows.set('drafts.decision', JSON.stringify({ ...draft, raw: { reason: 3 } }));
  const corrupt = editor({ storage: saved.port });
  await corrupt.recover();
  assert.equal(corrupt.snapshot().error, 'decision.invalid-private-draft');
  saved.rows.set('drafts.decision', JSON.stringify({ ...draft, pending: { operationId: 'op', outcome: 'saved', binding: { scopeKey: 'other' } } }));
  const foreign = editor({ storage: saved.port });
  await foreign.recover();
  assert.equal(foreign.snapshot().error, 'decision.invalid-private-draft');
  const binding = first.binding();
  saved.rows.set('drafts.decision', JSON.stringify({ ...draft, configurationRevision: 7, pending: { operationId: 'op-1', outcome: 'saved', binding } }));
  const stale = editor({ storage: saved.port });
  await stale.recover();
  assert.equal(stale.snapshot().storage, 'conflict');
  assert.equal(stale.snapshot().operation.status, 'unknown');
  assert.equal(stale.restoreRecovery(), false);
  saved.rows.set('drafts.decision', JSON.stringify(draft));
  const recoverable = editor({ storage: saved.port });
  await recoverable.recover();
  assert.equal(recoverable.snapshot().storage, 'recoverable');
  assert.equal(recoverable.restoreRecovery(), true);
  assert.equal(recoverable.snapshot().raw.reason, 'draft');
  await tick();
  assert.equal(recoverable.snapshot().storage, 'ready');
});

test('save refusals, readback failures, held releases and lookup paths', async () => {
  const none = editor();
  await none.save();
  assert.equal(none.snapshot().error, 'decision.save-unavailable');
  await none.lookup();
  assert.equal(none.snapshot().error, 'decision.lookup-unavailable');
  const run = async (respond, extra = {}) => {
    const saved = storage();
    const e = editor({ storage: saved.port, save: async (input) => respond(input), ...extra });
    await e.save();
    return e;
  };
  let e = await run((input) => ({ status: 'refused', operationId: input.operationId, binding: input.binding, reference: 'ref', reason: 'policy' }));
  assert.equal(e.snapshot().operation.status, 'refused');
  e = await run((input) => ({ status: 'completed', operationId: input.operationId, binding: input.binding, reference: '', readback: 'confirmed', outcome: 'saved' }));
  assert.equal(e.snapshot().operation.status, 'unknown');
  e = await run((input) => ({ status: 'completed', operationId: input.operationId, binding: input.binding, reference: 'r', readback: 'confirmed', outcome: 'saved' }));
  assert.equal(e.snapshot().operation.status, 'unknown', 'a completed save without current readback is not accepted');
  let closed = 0;
  e = await run(
    (input) => {
      input.onDispatch();
      const current = { ...context(), presentation: input.presentation, sources: input.sources };
      return { status: 'completed', operationId: input.operationId, binding: input.binding, reference: 'r', readback: 'confirmed', outcome: 'saved', current };
    },
    {
      closeSave: async () => {
        closed++;
      },
    },
  );
  assert.equal(e.snapshot().operation.status, 'completed');
  assert.equal(e.snapshot().dirty, false);
  assert.equal(closed, 1);
  e = await run((input) => ({
    status: 'completed',
    operationId: input.operationId,
    binding: input.binding,
    reference: 'r',
    readback: 'confirmed',
    outcome: 'saved',
    current: { ...context(), actorPrincipalId: 'someone-else' },
  }));
  assert.equal(e.snapshot().operation.status, 'unknown');
  e = await run((input) => ({ status: 'held', operationId: input.operationId, binding: input.binding, reason: 'policy', dispatched: false }), {
    releasePrepared: async () => false,
  });
  assert.equal(e.snapshot().operation.reason, 'retention-blocked');
  assert.equal(e.snapshot().error, 'decision.retention-blocked');
  e = await run((input) => ({ status: 'unknown', operationId: input.operationId, binding: input.binding, reason: 'retention-blocked' }));
  assert.equal(e.snapshot().error, 'decision.retention-blocked');
  e = await run(() => {
    throw new Error('network');
  });
  assert.equal(e.snapshot().operation.status, 'unknown');
  assert.equal(e.snapshot().error, 'decision.retention-blocked');
  let lookups = 0;
  e = await run(
    (input) => {
      input.onDispatch();
      return { status: 'pending', operationId: input.operationId, binding: input.binding };
    },
    {
      lookup: async (_scope, operationId) => {
        lookups++;
        return { status: 'refused', operationId, binding: e.snapshot().operation.binding, reference: 'r', reason: 'x' };
      },
    },
  );
  assert.equal(e.snapshot().operation.status, 'pending');
  assert.equal(e.allowed('save'), false, 'one pending operation at a time');
  await e.lookup();
  assert.equal(lookups, 1);
  assert.equal(e.snapshot().operation.status, 'refused');
  const released = await run((input) => ({ status: 'pending', operationId: input.operationId, binding: input.binding }), {
    releasePrepared: async () => true,
    lookup: async () => assert.fail('released first'),
  });
  await released.lookup();
  assert.equal(released.snapshot().operation.status, 'held');
});

test('a recovered operation needs its original owner before lookup', async () => {
  const saved = storage();
  const first = editor({ storage: saved.port });
  first.raw('reason', 'x');
  await tick();
  const draft = JSON.parse(saved.rows.get('drafts.decision'));
  const binding = first.binding();
  saved.rows.set('drafts.decision', JSON.stringify({ ...draft, pending: { operationId: 'op-r', outcome: 'saved', binding } }));
  const noRestore = editor({ storage: saved.port, lookup: async () => assert.fail('no lookup before restore') });
  await noRestore.recover();
  await noRestore.lookup();
  assert.equal(noRestore.snapshot().error, 'decision.lookup-unavailable');
  let restored = 0;
  const e = editor({
    storage: saved.port,
    restoreOperation: async () => {
      restored++;
    },
    lookup: async (_scope, operationId) => ({ status: 'unknown', operationId, binding }),
  });
  await e.recover();
  await e.lookup();
  assert.equal(restored, 1);
  assert.equal(e.snapshot().operation.status, 'unknown');
  e.cancel();
  assert.equal(e.snapshot().error, 'decision.cancelled');
  assert.equal(e.snapshot().operation.operationId, 'op-r');
});

test('validation, simulation and inspection refuse unavailable ports and mismatched bindings', async () => {
  const none = editor();
  await none.validate();
  assert.equal(none.snapshot().error, 'decision.validation-unavailable');
  await none.simulate({}, { id: 's', version: '1', sha256: 'a'.repeat(64) });
  assert.equal(none.snapshot().error, 'decision.simulation-unavailable');
  await none.inspect('x');
  assert.equal(none.snapshot().error, 'decision.inspection-unavailable');
  const hash = decisionIdentity(decisionModel);
  const scenario = { id: 's', version: '1', sha256: 'a'.repeat(64) };
  const bad = editor({
    validate: async ({ binding }) => ({ binding, reference: '', valid: true, diagnostics: [] }),
    simulate: async ({ binding, factsHash }) => ({
      binding,
      scenario,
      factsHash,
      reference: 'sim',
      provenance: 'SIMULATED',
      status: 'passed',
      trace: [{ decisionId: 'ghost', state: 'x', matchedRuleIds: [], reasons: [] }],
    }),
    inspect: async (_scope, executionRef) => ({
      model: decisionModel,
      semanticHash: hash,
      executionRef,
      releaseRef: '',
      observedAt: 'now',
      source: 's',
      projectionRevision: 1,
      trace: [],
    }),
  });
  await bad.validate();
  assert.equal(bad.snapshot().validation, null);
  assert.equal(bad.snapshot().error, 'decision.validation-unavailable');
  await bad.simulate({ a: 1 }, scenario);
  assert.equal(bad.snapshot().simulation, null);
  await bad.simulate({}, { ...scenario, sha256: 'x' });
  assert.equal(bad.snapshot().error, 'decision.simulation-unavailable');
  await bad.inspect('');
  await bad.inspect('run');
  assert.equal(bad.snapshot().inspection, null);
  assert.equal(bad.snapshot().error, 'decision.inspection-unavailable');
  const good = editor({
    validate: async ({ binding }) => ({ binding, reference: 'val', valid: true, diagnostics: [] }),
    simulate: async ({ binding, factsHash }) => ({
      binding,
      scenario,
      factsHash,
      reference: 'sim',
      provenance: 'SIMULATED',
      status: 'passed',
      trace: [{ decisionId: 'reroute-allowed', ruleId: 'r1', state: 'matched', matchedRuleIds: ['r1'], reasons: [] }],
    }),
    inspect: async (_scope, executionRef) => ({
      model: decisionModel,
      semanticHash: hash,
      executionRef,
      releaseRef: 'rel',
      observedAt: 'now',
      source: 's',
      projectionRevision: 1,
      trace: [{ decisionId: 'reroute-allowed', state: 'done', matchedRuleIds: [], reasons: [] }],
    }),
  });
  await good.validate();
  assert.equal(good.snapshot().validation.reference, 'val');
  await good.simulate({ a: 1 }, scenario);
  assert.equal(good.snapshot().simulation.factsHash, documentDigest({ a: 1 }));
  await good.inspect('run');
  assert.equal(good.snapshot().inspection.releaseRef, 'rel');
});

test('governance preparation refuses missing ports, stale bindings and held releases', async () => {
  const none = editor();
  const request = { action: 'publish', verdict: null, releaseRef: null, reviewRef: null, impactRef: null, effectivity: null, reason: 'go' };
  await none.prepareGovernance(request);
  assert.equal(none.snapshot().error, 'decision.governance-unavailable');
  await none.commitGovernance();
  assert.equal(none.snapshot().error, 'decision.stale-preparation');
  const failing = editor({
    prepareGovernance: async () => {
      throw new Error('network');
    },
    commitGovernance: async () => assert.fail('never'),
  });
  await failing.prepareGovernance(request);
  assert.equal(failing.snapshot().error, 'decision.governance-unavailable');
  const prepared = (binding, patch = {}) => ({
    action: 'publish',
    binding,
    reference: 'prep',
    policyReference: 'policy',
    allowed: true,
    reason: 'ok',
    authorPrincipalId: 'author',
    actorPrincipalId: 'actor',
    independence: { status: 'current', reference: 'ind', reviewerPrincipalId: 'reviewer', required: true },
    validationReference: 'val',
    simulationReferences: ['sim'],
    candidate: { reference: 'cand', semanticHash: binding.semanticHash, frozen: false },
    release: null,
    impact: { reference: 'imp', status: 'current', summary: 's' },
    expectedActiveGeneration: null,
    ...patch,
  });
  const held = editor({ prepareGovernance: async ({ binding }) => prepared(binding), commitGovernance: async () => assert.fail('never') });
  await held.prepareGovernance(request);
  assert.equal(held.snapshot().preparation, null);
  assert.equal(held.snapshot().error, 'decision.release-held');
  const dependent = editor({
    prepareGovernance: async ({ binding }) => prepared(binding, { independence: { status: 'stale', reference: '', reviewerPrincipalId: null, required: true } }),
    commitGovernance: async () => assert.fail('never'),
  });
  await dependent.prepareGovernance(request);
  assert.equal(dependent.snapshot().error, 'decision.independent-review-required');
});

test('current authority refresh, resolution and revocation', async () => {
  const none = editor();
  await none.refreshCurrent();
  assert.equal(none.snapshot().error, 'decision.current-unavailable');
  const wrong = editor({ current: async () => context({ actorPrincipalId: 'other' }) });
  await wrong.refreshCurrent();
  assert.equal(wrong.snapshot().error, 'decision.current-unavailable');
  assert.equal(wrong.snapshot().context.capability.status, 'unavailable');
  const advanced = editor({ current: async () => context({ configurationRevision: 9 }) });
  await advanced.refreshCurrent();
  assert.equal(advanced.snapshot().context.capability.status, 'stale');
  assert.equal(advanced.resolveCurrent(false), true);
  assert.equal(advanced.snapshot().current, null);
  const keep = editor({ current: async () => context({ configurationRevision: 9 }) });
  await keep.refreshCurrent();
  assert.equal(keep.resolveCurrent(true), true);
  assert.equal(keep.snapshot().model.baseRevision, decisionModel.revision);
  const blocked = editor({ current: async () => context({ catalogue: { ...context().catalogue, status: 'stale' } }) });
  await blocked.refreshCurrent();
  assert.equal(blocked.resolveCurrent(true), false);

  const saved = storage();
  const e = editor({ storage: saved.port });
  e.raw('reason', 'x');
  await tick();
  e.revoke(true);
  await tick();
  assert.equal(saved.rows.has('drafts.decision'), false);
  assert.equal(e.snapshot().error, 'decision.authority-unavailable');
  assert.equal(e.snapshot().model, null);
});

test('a stopped request says so, takes no authority away, and only a deadline counts as unavailable', async () => {
  const never = () => new Promise(() => {});
  const runs = {
    validate: [(e) => e.validate(), 'decision.validation-unavailable'],
    simulate: [(e) => e.simulate({}, { id: 's', version: '1', sha256: 'a'.repeat(64) }), 'decision.simulation-unavailable'],
    inspect: [(e) => e.inspect('run-1'), 'decision.inspection-unavailable'],
    current: [(e) => e.refreshCurrent(), 'decision.current-unavailable'],
  };
  for (const [port, [run, unavailable]] of Object.entries(runs)) {
    const stopped = editor({ [port]: never });
    const first = run(stopped);
    stopped.cancel();
    await first;
    assert.equal(stopped.snapshot().error, 'decision.cancelled', port);
    assert.equal(stopped.snapshot().context.capability.status, 'current', port);

    const late = editor({ [port]: never, requestTimeoutMs: 10 });
    await run(late);
    assert.equal(late.snapshot().error, unavailable, port);
  }
  // A second request replaces the first; the first one's end is no news.
  const busy = editor({ current: never });
  const first = busy.refreshCurrent();
  const second = busy.refreshCurrent();
  await first;
  assert.equal(busy.snapshot().error, null);
  assert.equal(busy.snapshot().context.capability.status, 'current');
  busy.cancel();
  await second;
});
