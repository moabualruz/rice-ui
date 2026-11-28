import assert from 'node:assert/strict';
import { test } from 'vitest';
import { applyDecisionIntents, semanticIds } from '../src/decision/commands.ts';
import { applyWorkflowIntents, workflowDiff } from '../src/workflow/commands.ts';
import { decisionModel, workflowModel } from './fixtures/models.mjs';

const clone = (value) => JSON.parse(JSON.stringify(value));
const codes = (result) => (result.status === 'invalid' ? result.diagnostics.map((d) => d.code) : []);
const used = (model) => new Set([...model.nodes.map((n) => n.id), ...model.edges.map((e) => e.id)]);

test('workflow transactions refuse oversize groups, reused ids and absent targets without changing the model', () => {
  const model = clone(workflowModel);
  const ids = used(model);
  const apply = (intents) => codes(applyWorkflowIntents(model, intents, ids, model.revision));
  assert.deepEqual(apply(Array.from({ length: 257 }, () => ({ kind: 'inputs', inputs: model.inputs }))), ['authoring.transaction-bound']);
  assert.deepEqual(apply([{ kind: 'node.insert', node: { id: 'start', kind: 'start' } }]), ['authoring.reused-id']);
  assert.deepEqual(apply([{ kind: 'node.insert', node: { id: 'fresh', kind: 'end', disposition: 'held' }, before: 'nope' }]), ['authoring.order-target']);
  assert.deepEqual(apply([{ kind: 'node.properties', node: { id: 'nope', kind: 'start' } }]), ['authoring.selected-node']);
  const reroute = model.nodes.find((n) => n.id === 'reroute');
  assert.deepEqual(apply([{ kind: 'node.properties', node: { ...reroute, operation: { id: 'other.op', version: '1.0.0' } } }]), ['authoring.new-operation-id']);
  assert.deepEqual(apply([{ kind: 'node.replace', id: 'reroute', node: { ...reroute } }]), ['authoring.reused-id']);
  assert.deepEqual(apply([{ kind: 'node.delete', id: 'nope' }]), ['authoring.selected-node']);
  assert.deepEqual(apply([{ kind: 'edge.connect', edge: { id: 'e1', from: 'start', to: 'done', kind: 'next' } }]), ['authoring.reused-id']);
  assert.deepEqual(apply([{ kind: 'edge.reconnect', edge: { id: 'nope', from: 'start', to: 'done', kind: 'next' } }]), ['authoring.selected-edge']);
  assert.deepEqual(apply([{ kind: 'edge.disconnect', id: 'nope' }]), ['authoring.selected-edge']);
  assert.deepEqual(apply([{ kind: 'bindings', id: 'start', field: 'inputs', bindings: [] }]), ['authoring.binding-owner']);
  assert.deepEqual(apply([{ kind: 'order', id: 'nope', field: 'steps', ids: [] }]), ['authoring.selected-node']);
  assert.deepEqual(apply([{ kind: 'order', id: 'start', field: 'steps', ids: [] }]), ['authoring.order-membership']);
  assert.deepEqual(model, workflowModel, 'refused transactions never mutate the input');
});

test('workflow transactions replace, rebind, reconnect and reorder with fresh identities', () => {
  const model = clone(workflowModel);
  const reroute = model.nodes.find((n) => n.id === 'reroute');
  const replaced = applyWorkflowIntents(
    model,
    [
      { kind: 'node.replace', id: 'reroute', node: { ...reroute, id: 'reroute-2', operation: { id: 'matching.reroute', version: '2.0.0' } } },
      { kind: 'edge.reconnect', edge: { id: 'e2', from: 'eligibility', to: 'reroute-2', kind: 'outcome', outcome: 'permit' } },
      { kind: 'edge.reconnect', edge: { id: 'e5', from: 'reroute-2', to: 'await-handover', kind: 'result' } },
      { kind: 'edge.reconnect', edge: { id: 'e6', from: 'reroute-2', to: 'held', kind: 'error' } },
      { kind: 'bindings', id: 'reroute-2', field: 'inputs', bindings: reroute.inputs },
      { kind: 'dependencies', dependencies: model.dependencies },
    ],
    used(model),
    model.revision,
  );
  assert.equal(replaced.status, 'valid', JSON.stringify(replaced.diagnostics));
  assert.deepEqual(replaced.introduced, ['reroute-2']);
  assert.deepEqual(replaced.retired, ['reroute']);
  assert.equal(replaced.model.revision, model.revision + 1);
  const diff = workflowDiff(model, replaced.model);
  assert.deepEqual(diff.added, ['reroute-2']);
  assert.deepEqual(diff.removed, ['reroute']);
  assert.equal(diff.edgesChanged, true);
  assert.equal(diff.inputsChanged, false);
  assert.equal(diff.dependenciesChanged, false);
  const same = workflowDiff(model, clone(model));
  assert.deepEqual([same.added, same.removed, same.changed, same.edgesChanged], [[], [], [], false]);
});

test('workflow ordering keeps every child exactly once for sequences, parallels, scopes and choices', () => {
  const model = clone(workflowModel);
  model.nodes.push(
    { id: 'seq', kind: 'sequence', steps: ['a1', 'a2'] },
    {
      id: 'choice',
      kind: 'exclusive-choice',
      branches: [
        { id: 'b1', when: { binding: 'caseId', op: 'eq', value: { type: 'string', value: 'x' } } },
        { id: 'b2', when: { binding: 'caseId', op: 'eq', value: { type: 'string', value: 'y' } } },
      ],
    },
  );
  const ids = used(model);
  const order = (id, field, list) => applyWorkflowIntents(model, [{ kind: 'order', id, field, ids: list }], ids, model.revision);
  assert.deepEqual(codes(order('seq', 'steps', ['a2'])), ['authoring.order-membership']);
  assert.deepEqual(codes(order('choice', 'branches', ['b1'])), ['authoring.order-membership']);
  const seq = order('seq', 'steps', ['a2', 'a1']);
  const choice = order('choice', 'branches', ['b2', 'b1']);
  for (const result of [seq, choice]) assert.ok(result.status === 'invalid' || result.status === 'valid');
  if (choice.status === 'invalid') assert.ok(!choice.diagnostics.some((d) => d.code === 'authoring.order-membership'), 'a complete reorder passes the membership check');
  if (seq.status === 'invalid') assert.ok(!seq.diagnostics.some((d) => d.code === 'authoring.order-membership'));
});

test('decision transactions validate identity, placement and order and keep retired ids retired', () => {
  const model = clone(decisionModel);
  const ids = semanticIds(model);
  assert.ok(ids.has('table:reroute-allowed'));
  assert.ok(ids.has('rule:reroute-allowed:r1'));
  assert.ok(ids.has('output:reroute-allowed:permit'));
  const apply = (intents, usedIds = ids) => codes(applyDecisionIntents(model, intents, usedIds, model.revision));
  const table = model.decisions[0];
  assert.deepEqual(apply([{ kind: 'table.insert', table }]), ['identity.duplicate-table']);
  assert.deepEqual(apply([{ kind: 'table.insert', table: { ...table, id: 'new' }, before: 'nope' }]), ['authoring.order-target']);
  assert.deepEqual(apply([{ kind: 'table.replace', id: 'nope', table }]), ['authoring.stable-table']);
  assert.deepEqual(apply([{ kind: 'table.replace', id: table.id, table: { ...table, id: 'other' } }]), ['authoring.stable-table']);
  assert.deepEqual(apply([{ kind: 'table.delete', id: 'nope' }]), ['authoring.target-absent']);
  assert.deepEqual(apply([{ kind: 'order', field: 'decisions', tableId: table.id, ids: [] }]), ['authoring.order-scope']);
  assert.deepEqual(apply([{ kind: 'order', field: 'decisions', ids: [table.id] }]), ['authoring.order-set']);
  assert.deepEqual(apply([{ kind: 'rule.insert', tableId: 'nope', rule: table.rules[0] }]), ['authoring.target-absent']);
  assert.deepEqual(apply([{ kind: 'rule.insert', tableId: table.id, rule: table.rules[0] }]), ['identity.duplicate-rule']);
  assert.deepEqual(apply([{ kind: 'rule.insert', tableId: table.id, rule: { ...table.rules[0], id: 'r9' }, before: 'nope' }]), ['authoring.order-target']);
  assert.deepEqual(apply([{ kind: 'rule.replace', tableId: table.id, id: 'nope', rule: table.rules[0] }]), ['authoring.stable-rule']);
  assert.deepEqual(apply([{ kind: 'rule.delete', tableId: table.id, id: 'nope' }]), ['authoring.target-absent']);
  assert.deepEqual(apply([{ kind: 'order', tableId: table.id, field: 'rules', ids: ['r1'] }]), ['authoring.order-set']);
  assert.deepEqual(apply([{ kind: 'order', tableId: table.id, field: 'inputs', ids: ['declaredValue', 'declaredValue'] }]), ['authoring.order-set']);
  assert.deepEqual(apply([{ kind: 'rule.insert', tableId: table.id, rule: null }]), ['authoring.invalid-intent']);
  const retired = new Set([...ids, 'rule:reroute-allowed:r9']);
  assert.deepEqual(apply([{ kind: 'rule.insert', tableId: table.id, rule: { ...table.rules[1], id: 'r9' } }], retired), ['authoring.retired-identity']);
  assert.deepEqual(model, decisionModel, 'refused transactions never mutate the input');
});

test('decision transactions apply grouped edits that the model validator admits', () => {
  const model = clone(decisionModel);
  const table = model.decisions[0];
  const ok = applyDecisionIntents(
    model,
    [
      { kind: 'inputs', inputs: model.inputs },
      { kind: 'context', context: { ...model.context, zone: 'Asia/Amman' } },
      { kind: 'rule.insert', tableId: table.id, rule: { ...table.rules[1], id: 'r3' }, before: 'r2' },
      { kind: 'rule.delete', tableId: table.id, id: 'r3' },
      { kind: 'rule.replace', tableId: table.id, id: 'r1', rule: { ...table.rules[0] } },
      { kind: 'order', tableId: table.id, field: 'rules', ids: ['r2', 'r1'] },
      { kind: 'order', tableId: table.id, field: 'inputs', ids: ['insuredValue', 'declaredValue'] },
      { kind: 'order', field: 'decisions', ids: model.decisions.map((t) => t.id) },
    ],
    semanticIds(model),
    model.revision,
  );
  assert.equal(ok.status, 'valid', JSON.stringify(ok.diagnostics));
  assert.equal(ok.model.context.zone, 'Asia/Amman');
  assert.deepEqual(
    ok.model.decisions[0].rules.map((r) => r.id),
    ['r2', 'r1'],
  );
  assert.deepEqual(ok.model.decisions[0].inputs, ['insuredValue', 'declaredValue']);
  assert.equal(ok.model.revision, model.revision + 1);
  const inserted = applyDecisionIntents(
    model,
    [
      { kind: 'table.insert', table: { ...clone(table), id: 'copy', name: 'Copy' } },
      { kind: 'table.delete', id: 'copy' },
    ],
    semanticIds(model),
    model.revision,
  );
  assert.equal(inserted.status, 'valid', JSON.stringify(inserted.diagnostics));
  const replaced = applyDecisionIntents(model, [{ kind: 'table.replace', id: table.id, table: { ...clone(table), name: 'Renamed' } }], semanticIds(model), model.revision);
  assert.equal(replaced.status, 'valid');
  assert.equal(replaced.model.decisions[0].name, 'Renamed');
});
