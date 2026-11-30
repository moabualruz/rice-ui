import type { WorkflowNode } from './types.js';
/** Incomplete author-entered forms, not installed operations/facts. Only a complete validated transaction commits. */
export function constructForm(kind: WorkflowNode['kind'], id: string): unknown {
  const reference = { id: '', version: '' },
    deadline = { kind: 'fact-instant', binding: '', sourceZone: '' },
    predicate = { binding: '', op: 'eq', value: { type: 'boolean', value: false } };
  switch (kind) {
    case 'start':
      return { id, kind };
    case 'end':
      return { id, kind, disposition: 'held' };
    case 'sequence':
      return { id, kind, steps: [''] };
    case 'action':
      return { id, kind, operation: reference, inputs: [], idempotencyBinding: '' };
    case 'decision':
      return { id, kind, decision: { modelId: '', release: '', semanticHash: '', decisionId: '' }, facts: [] };
    case 'exclusive-choice':
      return { id, kind, branches: [{ id: '', when: predicate }] };
    case 'parallel':
      return { id, kind, branches: ['', ''], maxConcurrency: 2 };
    case 'join':
      return { id, kind, parallel: '' };
    case 'event-wait':
      return { id, kind, event: reference, correlationBinding: '', deadline };
    case 'timer':
      return { id, kind, deadline };
    case 'repeat':
      return { id, kind, body: '', maxIterations: 1, exitWhen: predicate, deadline };
    case 'subflow':
      return { id, kind, model: { modelId: '', release: '', semanticHash: '' }, inputs: [], ownership: 'child-workflow' };
    case 'error-scope':
      return { id, kind, contains: [''], handles: ['unknown-effect'] };
    case 'compensation-scope':
      return { id, kind, operation: reference, compensates: '', inputs: [] };
  }
}
export const constructKinds: readonly WorkflowNode['kind'][] = [
  'start',
  'end',
  'sequence',
  'action',
  'decision',
  'exclusive-choice',
  'parallel',
  'join',
  'event-wait',
  'timer',
  'repeat',
  'subflow',
  'error-scope',
  'compensation-scope',
];
