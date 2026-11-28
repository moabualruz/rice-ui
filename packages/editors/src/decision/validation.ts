import { canonicalJson, type DecisionModel, MODEL_BOUNDS, type ModelDiagnostic, sha256Hex, validateDecisionModel } from '@moabualruz/rice-flow-model';
import type { DecisionBinding, DecisionContext, DecisionPresentation } from './types.js';
export const semanticDecisionDocument = (model: DecisionModel): Omit<DecisionModel, 'semanticHash'> => {
  const value = { ...model };
  delete value.semanticHash;
  return value;
};
export const decisionIdentity = (model: DecisionModel) => sha256Hex(canonicalJson(semanticDecisionDocument(model)));
export const documentDigest = (value: unknown) => sha256Hex(canonicalJson(value));
export function validateDecisionAuthoring(value: unknown): { status: 'valid'; model: DecisionModel } | { status: 'invalid'; diagnostics: readonly ModelDiagnostic[] } {
  const checked = validateDecisionModel(value);
  if (checked.status === 'invalid') return checked;
  if (checked.model.semanticHash && checked.model.semanticHash !== decisionIdentity(checked.model))
    return {
      status: 'invalid',
      diagnostics: [{ path: ['semanticHash'], code: 'authoring.hash-mismatch', message: 'Reported hash does not match the exact canonical decision document' }],
    };
  return checked;
}
export function decisionImport(text: string) {
  if (text.length > MODEL_BOUNDS['api.command.maxModelPayloadBytes'])
    return { status: 'invalid' as const, diagnostics: [{ path: [], code: 'authoring.import-bound', message: 'Import exceeds the supported decision size' }] };
  try {
    return validateDecisionAuthoring(JSON.parse(text));
  } catch {
    return { status: 'invalid' as const, diagnostics: [{ path: [], code: 'authoring.import-json', message: 'Import must be complete supported canonical JSON' }] };
  }
}
export const emptyDecisionPresentation: DecisionPresentation = { revision: 0, labels: {}, hiddenColumns: [], displaySort: 'semantic' };
export function presentationValid(value: DecisionPresentation) {
  return (
    !!value &&
    Number.isSafeInteger(value.revision) &&
    value.revision >= 0 &&
    value.labels &&
    typeof value.labels === 'object' &&
    !Array.isArray(value.labels) &&
    Object.values(value.labels).every((label) => typeof label === 'string' && label.length <= 200) &&
    Array.isArray(value.hiddenColumns) &&
    value.hiddenColumns.length <= 256 &&
    value.hiddenColumns.every((id) => typeof id === 'string' && id.length <= 256) &&
    ['semantic', 'name'].includes(value.displaySort) &&
    canonicalJson(value).length <= 65536
  );
}
export function contextValid(context: DecisionContext) {
  const checked = validateDecisionAuthoring(context.model);
  return (
    checked.status === 'valid' &&
    context.serverRevision === checked.model.revision &&
    Number.isSafeInteger(context.configurationRevision) &&
    context.configurationRevision >= 0 &&
    !!context.configurationId &&
    !!context.scopeKey &&
    !!context.namespace &&
    !!context.actorPrincipalId &&
    presentationValid(context.presentation ?? emptyDecisionPresentation) &&
    Array.isArray(context.sources) &&
    context.sources.length <= 256 &&
    context.sources.every(
      (source) =>
        !!source.resource &&
        !!source.revision &&
        /^[a-f0-9]{64}$/.test(source.sha256) &&
        Array.isArray(source.nodeIds) &&
        source.nodeIds.every((id: unknown) => typeof id === 'string' && context.model.decisions.some((table) => table.id === id)),
    ) &&
    !!context.catalogue &&
    canonicalJson(context.catalogue.profile) === canonicalJson(context.model.profile) &&
    canonicalJson(context.catalogue.evaluator) === canonicalJson(context.model.evaluator)
  );
}
export function bindingOf(context: DecisionContext, model: DecisionModel, presentation: DecisionPresentation, sources: DecisionContext['sources']): DecisionBinding {
  return {
    scopeKey: context.scopeKey,
    configurationId: context.configurationId,
    configurationRevision: context.configurationRevision,
    modelId: model.modelId,
    modelRevision: model.revision,
    semanticHash: decisionIdentity(model),
    profile: model.profile,
    evaluator: model.evaluator,
    catalogueReference: context.catalogue.reference,
    presentationHash: documentDigest(presentation),
    sourcesHash: documentDigest(sources),
  };
}
export const sameBinding = (left: DecisionBinding, right: DecisionBinding) => canonicalJson(left) === canonicalJson(right);
export function decisionDiff(before: DecisionModel, after: DecisionModel) {
  const old = new Map(before.decisions.map((table) => [table.id, table])),
    next = new Map(after.decisions.map((table) => [table.id, table]));
  return {
    beforeHash: decisionIdentity(before),
    afterHash: decisionIdentity(after),
    added: [...next.keys()].filter((id) => !old.has(id)),
    removed: [...old.keys()].filter((id) => !next.has(id)),
    changed: [...next.keys()].filter((id) => old.has(id) && canonicalJson(old.get(id)) !== canonicalJson(next.get(id))),
    semanticOrder: before.decisions.map((table) => table.id).join('\0') !== after.decisions.map((table) => table.id).join('\0'),
    profileChanged: canonicalJson(before.profile) !== canonicalJson(after.profile),
    evaluatorChanged: canonicalJson(before.evaluator) !== canonicalJson(after.evaluator),
    inputsChanged: canonicalJson(before.inputs) !== canonicalJson(after.inputs),
    contextChanged: canonicalJson(before.context) !== canonicalJson(after.context),
  };
}
