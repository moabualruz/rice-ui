// Turning a JSON Schema validator's errors into config/v1/validate problems without ever copying the instance.
// The words come from the keyword and the schema's own parameters (limits, allowed values, property names), never from
// the data that failed: a validator error that echoes a value could echo a credential typed into the wrong field.
import type { ConfigProblem } from './config.js';
import { keyOfPointer } from './config.js';

export type RawSchemaError = {
  /** The JSON Pointer of the failing instance, e.g. /server/listen. */
  instancePath: string;
  /** The failing keyword: type, minimum, required, enum, pattern ... */
  keyword: string;
  /** The keyword's parameters from the schema (limit, type, allowedValues, missingProperty ...). */
  params: Record<string, unknown>;
};

const list = (values: unknown): string => (Array.isArray(values) ? values.map((v) => String(v)).join(', ') : typeof values === 'string' ? values : '');

export function problemFromSchemaError(error: RawSchemaError): ConfigProblem {
  const base = keyOfPointer(error.instancePath);
  const p = error.params;
  const withKey = (name: unknown) => (base ? `${base}.${String(name)}` : String(name));
  let key = base || undefined;
  let message: string;
  switch (error.keyword) {
    case 'type':
      message = `Must be of type ${list(p.type)}.`;
      break;
    case 'minimum':
      message = `Must be at least ${String(p.limit)}.`;
      break;
    case 'maximum':
      message = `Must be at most ${String(p.limit)}.`;
      break;
    case 'exclusiveMinimum':
      message = `Must be greater than ${String(p.limit)}.`;
      break;
    case 'exclusiveMaximum':
      message = `Must be less than ${String(p.limit)}.`;
      break;
    case 'multipleOf':
      message = `Must be a multiple of ${String(p.multipleOf)}.`;
      break;
    case 'minLength':
      message = `Must be at least ${String(p.limit)} characters.`;
      break;
    case 'maxLength':
      message = `Must be at most ${String(p.limit)} characters.`;
      break;
    case 'minItems':
      message = `Must have at least ${String(p.limit)} items.`;
      break;
    case 'maxItems':
      message = `Must have at most ${String(p.limit)} items.`;
      break;
    case 'uniqueItems':
      message = 'Items must be unique.';
      break;
    case 'pattern':
      message = 'Does not match the required format.';
      break;
    case 'format':
      message = `Must be a valid ${String(p.format)}.`;
      break;
    case 'enum':
      message = `Must be one of: ${list(p.allowedValues)}.`;
      break;
    case 'const':
      message = 'Must be the fixed value.';
      break;
    case 'required':
      key = withKey(p.missingProperty);
      message = 'Is required.';
      break;
    case 'dependentRequired':
      key = withKey(p.missingProperty);
      message = `Is required when ${String(p.property)} is set.`;
      break;
    case 'additionalProperties':
    case 'unevaluatedProperties':
      key = withKey(p.additionalProperty ?? p.unevaluatedProperty);
      message = 'Unknown setting.';
      break;
    default:
      message = 'Is not valid.';
  }
  const problem: ConfigProblem = { code: `schema-${error.keyword.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, message, severity: 'error' };
  if (key) problem.key = key;
  return problem;
}
