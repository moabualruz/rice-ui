// Value helpers of the decision forms: canonical structured expression forms, finite choices and new list entries.
import { workflowTypes } from '../workflow/values.js';

export { workflowNumeric as decisionNumeric, workflowScalar as decisionScalar } from '../workflow/values.js';
export const decisionTypes = [...workflowTypes];
export const decisionTests = ['any', 'is-null', 'eq', 'ne', 'in', 'not-in', 'lt', 'le', 'gt', 'ge', 'between', 'not-between'];
export function decisionChoices(key: string, parent: Record<string, unknown>, path: readonly (string | number)[]) {
  if (key === 'op') return decisionTests;
  if (key === 'hitPolicy') return ['UNIQUE', 'FIRST'];
  if (key === 'unknown') return ['hold', 'deny', 'error'];
  if (key === 'kind' && path.includes('noMatch')) return ['hold', 'default'];
  if (key === 'type') return 'value' in parent || ['null', 'fact'].includes(String(parent.type)) ? [...decisionTypes, 'null', 'fact'] : decisionTypes;
  return null;
}
/** Finite canonical structured expression forms, not a second FEEL evaluator. */
export function decisionDiscriminator(parent: Record<string, unknown>, key: string, value: string) {
  if (key === 'op') {
    if (value === 'any' || value === 'is-null') return { op: value };
    const literal = { type: 'string', value: '' };
    if (value === 'in' || value === 'not-in') return { op: value, values: [literal] };
    if (value === 'between' || value === 'not-between') return { op: value, min: literal, max: literal, inclusive: true };
    return { op: value, value: parent.value ?? literal };
  }
  if (key === 'kind' && ['hold', 'default'].includes(value)) return value === 'hold' ? { kind: value } : { kind: value, then: [{ output: '', value: { type: 'null' } }] };
  if (key === 'type' && ('value' in parent || parent.type === 'null' || parent.type === 'fact'))
    return value === 'null'
      ? { type: value }
      : value === 'fact'
        ? { type: value, input: '' }
        : { type: value, value: value === 'boolean' ? false : value === 'integer' ? 0 : value === 'money-exact-decimal' ? { currency: '', minorUnits: 0 } : '' };
  const next = { ...parent, [key]: value };
  if (key === 'type' && ('factPath' in parent || 'id' in parent)) {
    if (value === 'enum') Reflect.set(next, 'values', parent.values ?? ['']);
    else Reflect.deleteProperty(next, 'values');
  }
  if (key === 'required' && 'factPath' in parent) {
    if (value === 'true') Reflect.set(next, 'unknown', parent.unknown ?? 'hold');
    else Reflect.deleteProperty(next, 'unknown');
  }
  return next;
}
export function decisionArrayEntry(path: readonly (string | number)[], mint: (kind: 'table' | 'rule' | 'output') => string) {
  const key = path.at(-1);
  if (key === 'decisions')
    return {
      id: mint('table'),
      name: '',
      hitPolicy: 'UNIQUE',
      inputs: [''],
      outputs: [{ id: mint('output'), type: 'string' }],
      rules: [],
      noMatch: { kind: 'hold' },
      requires: [],
    };
  if (key === 'rules') return { id: mint('rule'), when: [], then: [{ output: '', value: { type: 'null' } }] };
  if (key === 'inputs' && !path.includes('decisions')) return { name: '', type: 'string', factPath: '', required: true, nullable: false, unknown: 'hold' };
  if (key === 'outputs') return { id: mint('output'), type: 'string' };
  if (key === 'when') return { input: '', test: { op: 'any' } };
  if (key === 'then') return { output: '', value: { type: 'null' } };
  if (key === 'values' && path.includes('test')) return { type: 'string', value: '' };
  return '';
}
export const inputColumnAt = (path: readonly (string | number)[]) => typeof path.at(-1) === 'number' && path.at(-2) === 'inputs' && path.includes('decisions');
export const rowKey = (entry: unknown, index: number) => (entry && typeof entry === 'object' ? String(Reflect.get(entry, 'id') ?? index) : String(index));
