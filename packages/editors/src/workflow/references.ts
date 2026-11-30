import type { WorkflowEdge, WorkflowNode } from './types.js';

const ref = (id: string, map: ReadonlyMap<string, string>) => map.get(id) ?? id;
/** Rewrite semantic references only. Literal strings, labels, facts and immutable hashes remain verbatim. */
export function rewriteNodeReferences(node: WorkflowNode, map: ReadonlyMap<string, string>): WorkflowNode {
  const value = { ...node };
  if (value.kind === 'sequence') return { ...value, steps: value.steps.map((id) => ref(id, map)) as typeof value.steps };
  if (value.kind === 'parallel') return { ...value, branches: value.branches.map((id) => ref(id, map)) as typeof value.branches };
  if (value.kind === 'error-scope') return { ...value, contains: value.contains.map((id) => ref(id, map)) as typeof value.contains };
  if (value.kind === 'repeat') return { ...value, body: ref(value.body, map) };
  if (value.kind === 'join') return { ...value, parallel: ref(value.parallel, map) };
  const bindings = <T extends Extract<WorkflowNode, { inputs: unknown }>['inputs']>(list: T) =>
    list.map((binding) => (binding.source.kind === 'node-output' ? { ...binding, source: { ...binding.source, nodeId: ref(binding.source.nodeId, map) } } : binding));
  if (value.kind === 'decision') return { ...value, facts: bindings(value.facts) };
  if (value.kind === 'compensation-scope') return { ...value, compensates: ref(value.compensates, map), inputs: bindings(value.inputs) };
  if (value.kind === 'action' || value.kind === 'subflow') return { ...value, inputs: bindings(value.inputs) };
  return value;
}
export function rewriteEdgeReferences(edge: WorkflowEdge, map: ReadonlyMap<string, string>): WorkflowEdge {
  return { ...edge, from: ref(edge.from, map), to: ref(edge.to, map) };
}
export function contained(node: WorkflowNode): readonly string[] {
  return node.kind === 'sequence' ? node.steps : node.kind === 'parallel' ? node.branches : node.kind === 'error-scope' ? node.contains : node.kind === 'repeat' ? [node.body] : [];
}
