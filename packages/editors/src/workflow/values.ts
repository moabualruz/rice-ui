// Value helpers of the workflow property forms: finite choices, discriminator changes that keep compatible values,
// new list entries and exact scalars. Labels are not here: renderers read words through the kit i18n contract.
export const workflowTypes = ['boolean', 'string', 'enum', 'integer', 'money-exact-decimal', 'instant', 'local-date', 'time-zone'] as const;
export function workflowArrayEntry(path: readonly (string | number)[], group: 'node' | 'model', owner: unknown) {
  const name = path.at(-1);
  if (name === 'sources') return { resource: '', revision: '', sha256: '', nodeIds: [] };
  if (name === 'inputs' && group === 'model') return { name: '', type: 'string', factPath: '', required: true, nullable: false, unknown: 'hold' };
  if (name === 'inputs' || name === 'facts') return { name: '', type: 'string', source: { kind: 'input', input: '' } };
  if (name === 'decisionReleases') return { modelId: '', release: '', semanticHash: '', decisionId: '' };
  if (name === 'branches' && owner && typeof owner === 'object' && Reflect.get(owner, 'kind') === 'exclusive-choice')
    return { id: '', when: { binding: '', op: 'eq', value: { type: 'boolean', value: false } } };
  return '';
}
export function workflowChoices(key: string, parent: Record<string, unknown>, path: readonly (string | number)[]) {
  if (key === 'disposition') return ['successful', 'held', 'escalated', 'cancelled', 'failed'];
  if (key === 'ownership') return ['child-workflow', 'inline'];
  if (key === 'op') return ['eq', 'ne', 'lt', 'le', 'gt', 'ge'];
  if (key === 'unknown') return ['hold', 'deny', 'error'];
  if (key === 'currency') return ['AED', 'BHD', 'CAD', 'EGP', 'EUR', 'GBP', 'JOD', 'JPY', 'KWD', 'OMR', 'QAR', 'SAR', 'USD'];
  if (key === 'type') return 'value' in parent || parent.type === 'null' ? [...workflowTypes, 'null'] : [...workflowTypes];
  if (key === 'kind' && path.includes('source')) return ['input', 'node-output', 'literal'];
  if (key === 'kind' && path.includes('deadline')) return ['duration', 'fact-instant'];
  return null;
}
/** Finite discriminator changes retain compatible values, never convert unsupported text to an executable expression. */
export function workflowDiscriminator(parent: Record<string, unknown>, key: string, value: string) {
  if (key === 'kind' && ['input', 'node-output', 'literal'].includes(value))
    return value === 'input'
      ? { kind: value, input: '' }
      : value === 'node-output'
        ? { kind: value, nodeId: '', output: '' }
        : { kind: value, value: { type: 'string', value: '' } };
  if (key === 'kind' && ['duration', 'fact-instant'].includes(value)) return value === 'duration' ? { kind: value, duration: '' } : { kind: value, binding: '', sourceZone: '' };
  if (key === 'type' && ('value' in parent || parent.type === 'null'))
    return value === 'null'
      ? { type: value }
      : { type: value, value: value === 'boolean' ? false : value === 'integer' ? 0 : value === 'money-exact-decimal' ? { currency: '', minorUnits: 0 } : '' };
  if (key === 'type' && 'factPath' in parent) {
    const next = { ...parent, type: value };
    if (value === 'enum') Reflect.set(next, 'values', parent.values ?? ['']);
    else Reflect.deleteProperty(next, 'values');
    return next;
  }
  return { ...parent, [key]: value };
}
export function workflowScalar(text: string, numeric: boolean): string | number {
  if (!numeric || !/^[-+]?\d+$/.test(text)) return text;
  const number = Number(text);
  return Number.isSafeInteger(number) ? number : text;
}
export const workflowNumeric = (key: string, parent: Record<string, unknown>) =>
  typeof parent[key] === 'number' || ['minorUnits', 'maxConcurrency', 'maxIterations'].includes(key) || (key === 'value' && parent.type === 'integer');
