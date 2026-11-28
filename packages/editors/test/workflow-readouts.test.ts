import { defaultWorkflowAuthoringLabels } from '@moabualruz/rice-ui-core/contracts';
import { expect, test } from 'vitest';

import { choiceName, constructName, defaultFieldNames, fieldName, workflowDiff, workflowDiffChanges, workflowInspectionRows, workflowTraceRows } from '../src/workflow/index.js';
import { workflowModel } from './fixtures/models.mjs';

const words = defaultWorkflowAuthoringLabels;
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

test('display names come from the product map, then English, then the stored key', () => {
  expect(fieldName(['inputs', 0, 'source', 'value'])).toBe('Inputs / 1 / Source / Value');
  expect(fieldName(['inputs', 'custom'], { inputs: 'Entrées' })).toBe('Entrées / custom');
  expect(defaultFieldNames.sha256).toBe('SHA-256 digest');
  expect(choiceName('money-exact-decimal')).toBe('Exact money amount');
  expect(choiceName('eq', { eq: 'يساوي' })).toBe('يساوي');
  expect(constructName('parallel')).toBe('Parallel branches');
  expect(constructName('unregistered')).toBe('unregistered');
});

test('the structural comparison names every node change and the model-wide flags', () => {
  const before = copy(workflowModel);
  expect(workflowDiffChanges(null, words)).toEqual([]);
  expect(workflowDiffChanges(workflowDiff(before, before), words)).toEqual([]);
  // biome-ignore lint/suspicious/noExplicitAny: the test edits the model shape freely to produce each kind of change
  const after = copy(workflowModel) as any;
  after.nodes = after.nodes.filter((node: { id: string }) => node.id !== 'held');
  after.nodes.push({ id: 'extra', kind: 'end', disposition: 'failed' } as never);
  (after.nodes.find((node: { id: string }) => node.id === 'done') as { disposition: string }).disposition = 'escalated';
  after.edges = after.edges.slice(1);
  after.inputs = after.inputs.slice(1);
  after.dependencies = { ...after.dependencies, decisionReleases: [] };
  expect(workflowDiffChanges(workflowDiff(before, after), words)).toEqual([
    { field: 'Node extra', kind: 'added' },
    { field: 'Node held', kind: 'removed' },
    { field: 'Node done', kind: 'changed' },
    { field: 'Workflow edges', kind: 'changed' },
    { field: 'Typed inputs', kind: 'changed' },
    { field: 'Pinned dependencies', kind: 'changed' },
  ]);
});

test('trace and inspection rows keep the recorded order and only the supplied details', () => {
  expect(workflowTraceRows([{ nodeId: 'start', state: 'completed' }], words)).toEqual([{ key: 'node-start-0', position: 1, subject: 'Workflow node start', state: 'completed' }]);
  expect(
    workflowInspectionRows(
      [
        { nodeId: 'a', state: 'done' },
        { nodeId: 'b', state: 'running', operationRef: 'op-7' },
      ],
      words,
    ),
  ).toEqual([
    { key: 'a-0', position: 1, subject: 'Workflow node a', state: 'done', detail: null },
    { key: 'b-1', position: 2, subject: 'Workflow node b', state: 'running', detail: 'Operation reference: op-7' },
  ]);
});
