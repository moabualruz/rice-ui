// Readout rows of the workflow editor: the structural comparison against another model, the simulation trace and the
// pinned runtime inspection. The words come from the renderer (its resolved labels), so both platforms show the same
// rows in the catalog language. Ids, states and references are shown exactly as recorded.
import type { workflowDiff } from './commands.js';
import type { RuntimeInspection } from './types.js';

export type StructuralChangeKind = 'added' | 'removed' | 'changed';
export interface StructuralDiffChange {
  readonly field: string;
  readonly kind: StructuralChangeKind;
}
export type WorkflowDiffSummary = ReturnType<typeof workflowDiff>;

export interface WorkflowReadoutWords {
  readonly diffNode: string;
  readonly diffEdges: string;
  readonly diffInputs: string;
  readonly diffDependencies: string;
  readonly traceStep: string;
  readonly operationRef: string;
}

const fill = (template: string, id: string) => template.replace('{id}', id);

/** Named structural changes, in a stable order: added, removed and changed nodes, then the model-wide flags. */
export function workflowDiffChanges(diff: WorkflowDiffSummary | null, words: WorkflowReadoutWords): readonly StructuralDiffChange[] {
  if (!diff) return [];
  return [
    ...diff.added.map((id) => ({ field: fill(words.diffNode, id), kind: 'added' as const })),
    ...diff.removed.map((id) => ({ field: fill(words.diffNode, id), kind: 'removed' as const })),
    ...diff.changed.map((id) => ({ field: fill(words.diffNode, id), kind: 'changed' as const })),
    ...(diff.edgesChanged ? [{ field: words.diffEdges, kind: 'changed' as const }] : []),
    ...(diff.inputsChanged ? [{ field: words.diffInputs, kind: 'changed' as const }] : []),
    ...(diff.dependenciesChanged ? [{ field: words.diffDependencies, kind: 'changed' as const }] : []),
  ];
}

export interface WorkflowTraceRow {
  readonly key: string;
  readonly position: number;
  readonly subject: string;
  readonly state: string;
}

/** Simulation trace rows in recorded order. */
export function workflowTraceRows(trace: readonly { readonly nodeId: string; readonly state: string }[], words: WorkflowReadoutWords): readonly WorkflowTraceRow[] {
  return trace.map((step, index) => ({ key: `node-${step.nodeId}-${index}`, position: index + 1, subject: fill(words.traceStep, step.nodeId), state: step.state }));
}

export interface WorkflowInspectionRow extends WorkflowTraceRow {
  readonly detail: string | null;
}

/** Runtime inspection rows in recorded order; an operation reference is shown only when the projection supplied one. */
export function workflowInspectionRows(events: RuntimeInspection['events'], words: WorkflowReadoutWords): readonly WorkflowInspectionRow[] {
  return events.map((event, index) => ({
    key: `${event.nodeId}-${index}`,
    position: index + 1,
    subject: fill(words.traceStep, event.nodeId),
    state: event.state,
    detail: event.operationRef ? `${words.operationRef}: ${event.operationRef}` : null,
  }));
}
