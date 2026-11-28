import {
  canonicalJson,
  MODEL_BOUNDS,
  MODEL_ROUTES,
  type ModelDiagnostic,
  sha256Hex,
  validateWorkflowModel,
  type WorkflowEdge,
  type WorkflowModel,
  type WorkflowNode,
} from '@moabualruz/rice-flow-model';
/** The accepted verbatim canonical model, excluding ONLY its reported semanticHash. */
export function semanticDocument(model: WorkflowModel): Omit<WorkflowModel, 'semanticHash'> {
  const value = { ...model };
  delete value.semanticHash;
  return value;
}
export const semanticIdentity = (model: WorkflowModel) => sha256Hex(canonicalJson(semanticDocument(model)));
export function operationIdentity(node: WorkflowNode) {
  return canonicalJson(
    node.kind === 'action' || node.kind === 'compensation-scope'
      ? [node.kind, node.operation]
      : node.kind === 'decision'
        ? [node.kind, node.decision]
        : node.kind === 'subflow'
          ? [node.kind, node.model]
          : [node.kind],
  );
}
export function routesFor(node: WorkflowNode): readonly string[] {
  if (node.kind === 'decision') return MODEL_ROUTES.decisionOutcomes.required.map((outcome) => 'outcome:' + outcome);
  if (node.kind === 'exclusive-choice') return [...node.branches.map((branch) => 'branch:' + branch.id), 'default'];
  if (node.kind === 'parallel') return node.branches.map((id) => 'parallel-branch:' + id);
  return [...MODEL_ROUTES.requiredRoutes[node.kind], ...(node.kind === 'error-scope' ? ['next'] : [])];
}
export function routeKey(edge: WorkflowEdge) {
  return edge.kind === 'outcome'
    ? 'outcome:' + edge.outcome
    : edge.kind === 'branch'
      ? 'branch:' + edge.branch
      : edge.kind === 'parallel-branch'
        ? 'parallel-branch:' + edge.to
        : edge.kind;
}
export function validateAuthoring(value: unknown): { status: 'valid'; model: WorkflowModel } | { status: 'invalid'; diagnostics: readonly ModelDiagnostic[] } {
  const result = validateWorkflowModel(value);
  if (result.status === 'invalid') return result;
  const diagnostics: ModelDiagnostic[] = [];
  if (result.model.semanticHash && result.model.semanticHash !== semanticIdentity(result.model))
    diagnostics.push({ path: ['semanticHash'], code: 'authoring.hash-mismatch', message: 'The reported semantic hash must match the exact canonical document' });
  for (const node of result.model.nodes) {
    const required = routesFor(node);
    for (const route of required) {
      const edges = result.model.edges.filter((edge) => edge.from === node.id && routeKey(edge) === route);
      if (edges.length !== 1)
        diagnostics.push({
          path: ['nodes', result.model.nodes.indexOf(node)],
          nodeId: node.id,
          code: 'authoring.explicit-route',
          message: 'Exactly one explicit ' + route + ' route is required',
        });
    }
    if (node.kind === 'end' && result.model.edges.some((edge) => edge.from === node.id))
      diagnostics.push({
        path: ['nodes', result.model.nodes.indexOf(node)],
        nodeId: node.id,
        code: 'authoring.terminal-route',
        message: 'An end node cannot route to another node',
      });
  }
  return diagnostics.length ? { status: 'invalid', diagnostics } : { status: 'valid', model: result.model };
}
export function boundedImport(text: string) {
  if (text.length > MODEL_BOUNDS['workflow.model.maxSemanticJsonBytes'])
    return { status: 'invalid' as const, diagnostics: [{ path: [], code: 'authoring.import-bound', message: 'Import exceeds the supported semantic size' }] };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { status: 'invalid' as const, diagnostics: [{ path: [], code: 'authoring.import-json', message: 'Import must be canonical supported JSON' }] };
  }
  return validateAuthoring(raw);
}
