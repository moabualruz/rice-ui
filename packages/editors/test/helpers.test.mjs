import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  decisionArrayEntry,
  decisionChoices,
  decisionDiscriminator,
  decisionNumeric,
  decisionScalar,
  decisionTests,
  decisionTypes,
  inputColumnAt,
  rowKey,
} from '../src/decision/values.ts';
import { NATIVE_TABLET_SHORTEST_SIDE, nativeDeviceClass } from '../src/shared/device-class.ts';
import { constructForm, constructKinds } from '../src/workflow/forms.ts';
import { contained, rewriteEdgeReferences, rewriteNodeReferences } from '../src/workflow/references.ts';
import { workflowArrayEntry, workflowChoices, workflowDiscriminator, workflowNumeric, workflowScalar, workflowTypes } from '../src/workflow/values.ts';

test('the device class splits phones and tablets on the shortest side in both orientations', () => {
  assert.equal(NATIVE_TABLET_SHORTEST_SIDE, 600);
  assert.equal(nativeDeviceClass({ width: 375, height: 667 }), 'phone');
  assert.equal(nativeDeviceClass({ width: 932, height: 430 }), 'phone');
  assert.equal(nativeDeviceClass({ width: 744, height: 1133 }), 'tablet');
  assert.equal(nativeDeviceClass({ width: 1133, height: 744 }), 'tablet');
  assert.equal(nativeDeviceClass({ width: 600, height: 900 }), 'tablet');
});

test('every construct kind has a starting form carrying its id and kind', () => {
  assert.equal(constructKinds.length, 14);
  for (const kind of constructKinds) {
    const form = constructForm(kind, 'n1');
    assert.equal(form.id, 'n1');
    assert.equal(form.kind, kind);
  }
  assert.deepEqual(constructForm('end', 'e'), { id: 'e', kind: 'end', disposition: 'held' });
  assert.deepEqual(constructForm('parallel', 'p'), { id: 'p', kind: 'parallel', branches: ['', ''], maxConcurrency: 2 });
  assert.deepEqual(constructForm('timer', 't'), { id: 't', kind: 'timer', deadline: { kind: 'fact-instant', binding: '', sourceZone: '' } });
  assert.equal(constructForm('unknown', 'x'), undefined);
});

test('reference rewriting maps semantic node references only', () => {
  const map = new Map([
    ['a', 'A'],
    ['b', 'B'],
  ]);
  const out = { kind: 'node-output', nodeId: 'a', output: 'o' };
  const lit = { kind: 'literal', value: { type: 'string', value: 'a' } };
  assert.deepEqual(rewriteNodeReferences({ id: 's', kind: 'sequence', steps: ['a', 'c'] }, map).steps, ['A', 'c']);
  assert.deepEqual(rewriteNodeReferences({ id: 'p', kind: 'parallel', branches: ['a', 'b'] }, map).branches, ['A', 'B']);
  assert.deepEqual(rewriteNodeReferences({ id: 'e', kind: 'error-scope', contains: ['b'] }, map).contains, ['B']);
  assert.equal(rewriteNodeReferences({ id: 'r', kind: 'repeat', body: 'a' }, map).body, 'A');
  assert.equal(rewriteNodeReferences({ id: 'j', kind: 'join', parallel: 'b' }, map).parallel, 'B');
  const decision = rewriteNodeReferences({ id: 'd', kind: 'decision', facts: [{ name: 'f', source: out }] }, map);
  assert.equal(decision.facts[0].source.nodeId, 'A');
  const compensation = rewriteNodeReferences({ id: 'c', kind: 'compensation-scope', compensates: 'b', inputs: [{ name: 'i', source: lit }] }, map);
  assert.equal(compensation.compensates, 'B');
  assert.deepEqual(compensation.inputs[0].source, lit, 'a literal that equals an id stays verbatim');
  for (const kind of ['action', 'subflow']) assert.equal(rewriteNodeReferences({ id: 'x', kind, inputs: [{ name: 'i', source: out }] }, map).inputs[0].source.nodeId, 'A');
  assert.deepEqual(rewriteNodeReferences({ id: 'a', kind: 'start' }, map), { id: 'a', kind: 'start' });
  assert.deepEqual(rewriteEdgeReferences({ id: 'e1', from: 'a', to: 'z' }, map), { id: 'e1', from: 'A', to: 'z' });
  assert.deepEqual(contained({ kind: 'sequence', steps: ['a'] }), ['a']);
  assert.deepEqual(contained({ kind: 'parallel', branches: ['b'] }), ['b']);
  assert.deepEqual(contained({ kind: 'error-scope', contains: ['c'] }), ['c']);
  assert.deepEqual(contained({ kind: 'repeat', body: 'd' }), ['d']);
  assert.deepEqual(contained({ kind: 'start' }), []);
});

test('workflow value helpers give finite choices, new entries and exact scalars', () => {
  assert.deepEqual(workflowArrayEntry(['sources'], 'model'), { resource: '', revision: '', sha256: '', nodeIds: [] });
  assert.equal(workflowArrayEntry(['inputs'], 'model').unknown, 'hold');
  assert.deepEqual(workflowArrayEntry(['inputs'], 'node').source, { kind: 'input', input: '' });
  assert.equal(workflowArrayEntry(['facts'], 'node').name, '');
  assert.equal(workflowArrayEntry(['decisionReleases'], 'model').decisionId, '');
  assert.equal(workflowArrayEntry(['branches'], 'node', { kind: 'exclusive-choice' }).when.op, 'eq');
  assert.equal(workflowArrayEntry(['branches'], 'node', { kind: 'parallel' }), '');
  assert.equal(workflowChoices('disposition', {}, []).length, 5);
  assert.deepEqual(workflowChoices('ownership', {}, []), ['child-workflow', 'inline']);
  assert.equal(workflowChoices('op', {}, []).length, 6);
  assert.deepEqual(workflowChoices('unknown', {}, []), ['hold', 'deny', 'error']);
  assert.ok(workflowChoices('currency', {}, []).includes('JOD'));
  assert.deepEqual(workflowChoices('type', { value: 1 }, []), [...workflowTypes, 'null']);
  assert.deepEqual(workflowChoices('type', { type: 'null' }, []), [...workflowTypes, 'null']);
  assert.deepEqual(workflowChoices('type', {}, []), [...workflowTypes]);
  assert.deepEqual(workflowChoices('kind', {}, ['source']), ['input', 'node-output', 'literal']);
  assert.deepEqual(workflowChoices('kind', {}, ['deadline']), ['duration', 'fact-instant']);
  assert.equal(workflowChoices('name', {}, []), null);
  assert.deepEqual(workflowDiscriminator({}, 'kind', 'input'), { kind: 'input', input: '' });
  assert.deepEqual(workflowDiscriminator({}, 'kind', 'node-output'), { kind: 'node-output', nodeId: '', output: '' });
  assert.deepEqual(workflowDiscriminator({}, 'kind', 'literal'), { kind: 'literal', value: { type: 'string', value: '' } });
  assert.deepEqual(workflowDiscriminator({}, 'kind', 'duration'), { kind: 'duration', duration: '' });
  assert.deepEqual(workflowDiscriminator({}, 'kind', 'fact-instant'), { kind: 'fact-instant', binding: '', sourceZone: '' });
  assert.deepEqual(workflowDiscriminator({ value: 1 }, 'type', 'null'), { type: 'null' });
  assert.deepEqual(workflowDiscriminator({ type: 'null' }, 'type', 'boolean'), { type: 'boolean', value: false });
  assert.deepEqual(workflowDiscriminator({ value: 1 }, 'type', 'integer'), { type: 'integer', value: 0 });
  assert.deepEqual(workflowDiscriminator({ value: 1 }, 'type', 'money-exact-decimal'), { type: 'money-exact-decimal', value: { currency: '', minorUnits: 0 } });
  assert.deepEqual(workflowDiscriminator({ value: 1 }, 'type', 'string'), { type: 'string', value: '' });
  assert.deepEqual(workflowDiscriminator({ factPath: 'p', type: 'string' }, 'type', 'enum'), { factPath: 'p', type: 'enum', values: [''] });
  assert.deepEqual(workflowDiscriminator({ factPath: 'p', type: 'enum', values: ['a'] }, 'type', 'enum').values, ['a']);
  assert.deepEqual(workflowDiscriminator({ factPath: 'p', type: 'enum', values: ['a'] }, 'type', 'string'), { factPath: 'p', type: 'string' });
  assert.deepEqual(workflowDiscriminator({ a: 1 }, 'op', 'ne'), { a: 1, op: 'ne' });
  assert.equal(workflowScalar('12', false), '12');
  assert.equal(workflowScalar('-12', true), -12);
  assert.equal(workflowScalar('1.5', true), '1.5');
  assert.equal(workflowScalar('9007199254740993', true), '9007199254740993');
  assert.equal(workflowNumeric('x', { x: 1 }), true);
  assert.equal(workflowNumeric('minorUnits', {}), true);
  assert.equal(workflowNumeric('value', { type: 'integer' }), true);
  assert.equal(workflowNumeric('value', { type: 'string' }), false);
});

test('decision value helpers give structured expression forms and new entries', () => {
  assert.deepEqual(decisionTypes, [...workflowTypes]);
  assert.equal(decisionScalar('7', true), 7);
  assert.equal(decisionNumeric('minorUnits', {}), true);
  assert.equal(decisionChoices('op', {}, []), decisionTests);
  assert.deepEqual(decisionChoices('hitPolicy', {}, []), ['UNIQUE', 'FIRST']);
  assert.deepEqual(decisionChoices('unknown', {}, []), ['hold', 'deny', 'error']);
  assert.deepEqual(decisionChoices('kind', {}, ['noMatch']), ['hold', 'default']);
  assert.deepEqual(decisionChoices('type', { value: 1 }, []), [...decisionTypes, 'null', 'fact']);
  assert.deepEqual(decisionChoices('type', { type: 'fact' }, []), [...decisionTypes, 'null', 'fact']);
  assert.equal(decisionChoices('type', {}, []), decisionTypes);
  assert.equal(decisionChoices('kind', {}, []), null);
  assert.deepEqual(decisionDiscriminator({}, 'op', 'any'), { op: 'any' });
  assert.deepEqual(decisionDiscriminator({}, 'op', 'is-null'), { op: 'is-null' });
  assert.deepEqual(decisionDiscriminator({}, 'op', 'in'), { op: 'in', values: [{ type: 'string', value: '' }] });
  assert.equal(decisionDiscriminator({}, 'op', 'not-between').inclusive, true);
  assert.deepEqual(decisionDiscriminator({ value: { type: 'integer', value: 3 } }, 'op', 'lt'), { op: 'lt', value: { type: 'integer', value: 3 } });
  assert.deepEqual(decisionDiscriminator({}, 'op', 'eq').value, { type: 'string', value: '' });
  assert.deepEqual(decisionDiscriminator({}, 'kind', 'hold'), { kind: 'hold' });
  assert.equal(decisionDiscriminator({}, 'kind', 'default').then.length, 1);
  assert.deepEqual(decisionDiscriminator({ value: 1 }, 'type', 'null'), { type: 'null' });
  assert.deepEqual(decisionDiscriminator({ type: 'null' }, 'type', 'fact'), { type: 'fact', input: '' });
  assert.deepEqual(decisionDiscriminator({ type: 'fact' }, 'type', 'boolean'), { type: 'boolean', value: false });
  assert.deepEqual(decisionDiscriminator({ value: 1 }, 'type', 'integer').value, 0);
  assert.deepEqual(decisionDiscriminator({ value: 1 }, 'type', 'money-exact-decimal').value, { currency: '', minorUnits: 0 });
  assert.deepEqual(decisionDiscriminator({ value: 1 }, 'type', 'string').value, '');
  assert.deepEqual(decisionDiscriminator({ id: 'o', type: 'string' }, 'type', 'enum'), { id: 'o', type: 'enum', values: [''] });
  assert.deepEqual(decisionDiscriminator({ factPath: 'p', type: 'enum', values: ['x'] }, 'type', 'integer'), { factPath: 'p', type: 'integer' });
  assert.equal(decisionDiscriminator({ factPath: 'p', required: false }, 'required', 'true').unknown, 'hold');
  assert.equal(decisionDiscriminator({ factPath: 'p', required: true, unknown: 'deny' }, 'required', 'true').unknown, 'deny');
  assert.equal('unknown' in decisionDiscriminator({ factPath: 'p', required: true, unknown: 'deny' }, 'required', 'false'), false);
  assert.deepEqual(decisionDiscriminator({ a: 1 }, 'name', 'n'), { a: 1, name: 'n' });
  const minted = [];
  const mint = (kind) => {
    minted.push(kind);
    return `${kind}-${minted.length}`;
  };
  const table = decisionArrayEntry(['decisions'], mint);
  assert.equal(table.id, 'table-1');
  assert.equal(table.outputs[0].id, 'output-2');
  assert.equal(decisionArrayEntry(['decisions', 0, 'rules'], mint).id, 'rule-3');
  assert.equal(decisionArrayEntry(['inputs'], mint).unknown, 'hold');
  assert.equal(decisionArrayEntry(['decisions', 0, 'inputs'], mint), '');
  assert.equal(decisionArrayEntry(['outputs'], mint).type, 'string');
  assert.deepEqual(decisionArrayEntry(['when'], mint), { input: '', test: { op: 'any' } });
  assert.deepEqual(decisionArrayEntry(['then'], mint), { output: '', value: { type: 'null' } });
  assert.deepEqual(decisionArrayEntry(['test', 'values'], mint), { type: 'string', value: '' });
  assert.equal(decisionArrayEntry(['values'], mint), '');
  assert.equal(inputColumnAt(['decisions', 0, 'inputs', 1]), true);
  assert.equal(inputColumnAt(['inputs', 1]), false);
  assert.equal(rowKey({ id: 'r1' }, 3), 'r1');
  assert.equal(rowKey({}, 3), '3');
  assert.equal(rowKey('x', 2), '2');
});
