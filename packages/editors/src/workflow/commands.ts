import { canonicalJson, type ModelDiagnostic, type WorkflowEdge, type WorkflowModel, type WorkflowNode } from '@moabualruz/rice-flow-model';
import type { WorkflowIntent } from './types.js';
import { operationIdentity, validateAuthoring } from './validation.js';

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const diagnostic = (code: string, message: string, id?: string): ModelDiagnostic => ({ path: [], code, message, ...(id ? { nodeId: id } : {}) });
/** A complete semantic edit transaction. Invalid input preserves the current document and intended diagnostics. */
export function applyWorkflowIntents(model: WorkflowModel, intents: readonly WorkflowIntent[], usedIds: ReadonlySet<string>, baseRevision: number) {
  const nodes: WorkflowNode[] = clone(model.nodes),
    edges: WorkflowEdge[] = clone(model.edges),
    seenIds = new Set(usedIds);
  let inputs = clone(model.inputs),
    dependencies = clone(model.dependencies);
  const introduced: string[] = [],
    retired: string[] = [],
    fail = (code: string, message: string, id?: string) => ({ status: 'invalid' as const, diagnostics: [diagnostic(code, message, id)] });
  if (intents.length > 256) return fail('authoring.transaction-bound', 'The edit group is too large');
  for (const intent of intents) {
    if (intent.kind === 'node.insert') {
      if (nodes.some((node) => node.id === intent.node.id) || seenIds.has(intent.node.id)) return fail('authoring.reused-id', 'Create a fresh semantic node ID', intent.node.id);
      const before = intent.before ? nodes.findIndex((node) => node.id === intent.before) : nodes.length;
      if (before < 0) return fail('authoring.order-target', 'Insertion target is unavailable');
      nodes.splice(before, 0, clone(intent.node));
      introduced.push(intent.node.id);
      seenIds.add(intent.node.id);
    } else if (intent.kind === 'node.properties' || intent.kind === 'node.replace') {
      const id = intent.kind === 'node.replace' ? intent.id : intent.node.id,
        index = nodes.findIndex((node) => node.id === id);
      if (index < 0) return fail('authoring.selected-node', 'Selected node is unavailable', id);
      if (intent.kind === 'node.properties' && operationIdentity(nodes[index]) !== operationIdentity(intent.node))
        return fail('authoring.new-operation-id', 'Changing a semantic operation requires explicit replacement with a fresh ID', id);
      if (intent.kind === 'node.replace') {
        if (intent.node.id === id || seenIds.has(intent.node.id) || nodes.some((node) => node.id === intent.node.id))
          return fail('authoring.reused-id', 'Replacement must use a fresh semantic ID', id);
        retired.push(id);
        introduced.push(intent.node.id);
        seenIds.add(intent.node.id);
      }
      nodes[index] = clone(intent.node);
    } else if (intent.kind === 'node.delete') {
      const index = nodes.findIndex((node) => node.id === intent.id);
      if (index < 0) return fail('authoring.selected-node', 'Selected node is unavailable', intent.id);
      nodes.splice(index, 1);
      retired.push(intent.id);
    } else if (intent.kind === 'edge.connect') {
      if (edges.some((edge) => edge.id === intent.edge.id) || seenIds.has(intent.edge.id)) return fail('authoring.reused-id', 'Create a fresh semantic edge ID');
      edges.push(clone(intent.edge));
      introduced.push(intent.edge.id);
      seenIds.add(intent.edge.id);
    } else if (intent.kind === 'edge.reconnect') {
      const index = edges.findIndex((edge) => edge.id === intent.edge.id);
      if (index < 0) return fail('authoring.selected-edge', 'Selected edge is unavailable');
      edges[index] = clone(intent.edge);
    } else if (intent.kind === 'edge.disconnect') {
      const index = edges.findIndex((edge) => edge.id === intent.id);
      if (index < 0) return fail('authoring.selected-edge', 'Selected edge is unavailable');
      edges.splice(index, 1);
      retired.push(intent.id);
    } else if (intent.kind === 'bindings') {
      const index = nodes.findIndex((node) => node.id === intent.id),
        node = nodes[index];
      if (!node || !(intent.field in node)) return fail('authoring.binding-owner', 'This node has no such bindings', intent.id);
      nodes[index] = { ...node, [intent.field]: clone(intent.bindings) };
    } else if (intent.kind === 'order') {
      const index = nodes.findIndex((node) => node.id === intent.id),
        node = nodes[index];
      if (!node) return fail('authoring.selected-node', 'Selected node is unavailable', intent.id);
      if (node.kind === 'exclusive-choice' && intent.field === 'branches') {
        const previous = node.branches.map((branch) => branch.id);
        if (canonicalJson([...previous].sort()) !== canonicalJson([...intent.ids].sort()))
          return fail('authoring.order-membership', 'Reordering must retain every branch exactly once', node.id);
        nodes[index] = { ...node, branches: intent.ids.map((id) => node.branches.find((branch) => branch.id === id)!) } as WorkflowNode;
      } else {
        const previous =
          node.kind === 'sequence' && intent.field === 'steps'
            ? node.steps
            : node.kind === 'parallel' && intent.field === 'branches'
              ? node.branches
              : node.kind === 'error-scope' && intent.field === 'contains'
                ? node.contains
                : null;
        if (!previous || canonicalJson([...previous].sort()) !== canonicalJson([...intent.ids].sort()))
          return fail('authoring.order-membership', 'Reordering must retain the existing children exactly once', node.id);
        nodes[index] = { ...node, [intent.field]: [...intent.ids] };
      }
    } else if (intent.kind === 'inputs') inputs = clone(intent.inputs);
    else dependencies = clone(intent.dependencies);
  }
  const candidate = { ...model, nodes, edges, inputs, dependencies, baseRevision, revision: model.revision + 1 };
  delete candidate.semanticHash;
  const checked = validateAuthoring(candidate);
  return checked.status === 'invalid' ? checked : { status: 'valid' as const, model: checked.model, introduced, retired };
}
/** Stable field paths in a structural diff; display/coordinates are outside this semantic comparison. */
export function workflowDiff(current: WorkflowModel, next: WorkflowModel) {
  const before = new Map(current.nodes.map((node) => [node.id, node])),
    after = new Map(next.nodes.map((node) => [node.id, node]));
  return {
    added: [...after.keys()].filter((id) => !before.has(id)),
    removed: [...before.keys()].filter((id) => !after.has(id)),
    changed: [...after.keys()].filter((id) => before.has(id) && canonicalJson(before.get(id)) !== canonicalJson(after.get(id))),
    edgesChanged: canonicalJson(current.edges) !== canonicalJson(next.edges),
    inputsChanged: canonicalJson(current.inputs) !== canonicalJson(next.inputs),
    dependenciesChanged: canonicalJson(current.dependencies) !== canonicalJson(next.dependencies),
  };
}
