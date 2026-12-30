// The headless model behind ConfigForm (ticket rice-ui-v1/15): a CFG-0 configuration (rice-contracts config/v1,
// v1.1.0) as form fields, their effective values with the layer each came from, validation problems, and the changes
// a form would plan. DOM free and React free; a product wires the contract verbs (schema, explain, validate, plan,
// apply) to its own api/v1 and passes the results in.
import { isRedactedSecret, parseSecretRef, type RedactedSecret, secretRefText } from './secretRef.js';

/** The layers, lowest to highest precedence (config/v1/layer). */
export const LAYER_ORDER = ['built-in-defaults', 'system-or-server-file', 'user-file', 'committed-project-file', 'environment', 'cli-flags', 'request-parameters'] as const;
export type LayerName = (typeof LAYER_ORDER)[number];

export const layerRank = (layer: LayerName): number => LAYER_ORDER.indexOf(layer);

export type ConfigValueType = 'string' | 'integer' | 'number' | 'boolean' | 'duration' | 'array' | 'object' | 'secret-ref';

/** One entry of a config/v1/schema result. */
export type ConfigKey = {
  key: string;
  type: ConfigValueType;
  secret: boolean;
  requestOverridable?: boolean;
  default?: unknown;
  description?: string;
};

export type ConfigSchemaResult = {
  schema?: 'config/v1/schema';
  product: string;
  configSchemaVersion: string;
  keys: ConfigKey[];
  valuesSchema?: { ref: string; digest: string };
};

/** A config/v1/explain result: the effective value of one key and where it came from. A secret value is redacted. */
export type EffectiveEntry = {
  key: string;
  secret: boolean;
  value: unknown;
  sourceLayer: LayerName;
  locked: boolean;
  default: unknown;
};

/** One candidate of a config/v1/layer resolution. */
export type LayerCandidate = { layer: LayerName; value: unknown; sourceName?: string; bounded?: true };
export type LayerResolution = { key: string; precedence: LayerName[]; candidates: LayerCandidate[]; winner: LayerCandidate };

/** A config/v1/validate problem. */
export type ConfigProblem = { code: string; key?: string; message: string; severity: 'error' | 'warning' };

/** The JSON Schema keywords the form reads from the product's values schema to refine a field. */
export type JsonSchemaNode = {
  type?: string | string[];
  title?: string;
  description?: string;
  enum?: unknown[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: string;
  properties?: Record<string, JsonSchemaNode>;
  required?: string[];
  [keyword: string]: unknown;
};

export type ConfigField = {
  key: string;
  /** The first segment of the key; fields with one group render together. */
  group: string;
  /** The rest of the key. */
  name: string;
  type: ConfigValueType;
  secret: boolean;
  label: string;
  description?: string;
  default?: unknown;
  enum?: unknown[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  requestOverridable: boolean;
  /** Where the effective value came from and whether a lock makes it read only. */
  effective?: EffectiveEntry;
  locked: boolean;
};

const lookup = (schema: JsonSchemaNode | undefined, key: string): JsonSchemaNode | undefined => {
  let node = schema;
  for (const part of key.split('.')) {
    node = node?.properties?.[part];
    if (!node) return undefined;
  }
  return node;
};

/**
 * buildFields turns the product's key list into form fields, refined by its values JSON Schema (title, description,
 * enum and bounds of the property at the dotted key) and joined with the effective entries (source layer, lock).
 * Order follows the key list.
 */
export function buildFields(schema: ConfigSchemaResult, valuesSchema?: JsonSchemaNode, effective: readonly EffectiveEntry[] = []): ConfigField[] {
  const byKey = new Map(effective.map((e) => [e.key, e]));
  return schema.keys.map((k) => {
    const node = lookup(valuesSchema, k.key);
    const [group, ...rest] = k.key.split('.');
    const entry = byKey.get(k.key);
    return {
      key: k.key,
      group: rest.length === 0 ? '' : (group ?? ''),
      name: rest.length === 0 ? k.key : rest.join('.'),
      type: k.type,
      secret: k.secret || k.type === 'secret-ref',
      label: node?.title ?? k.key,
      description: node?.description ?? k.description,
      default: k.default,
      enum: node?.enum,
      minimum: node?.minimum,
      maximum: node?.maximum,
      minLength: node?.minLength,
      maxLength: node?.maxLength,
      pattern: node?.pattern,
      requestOverridable: k.requestOverridable ?? false,
      effective: entry,
      locked: entry?.locked ?? false,
    };
  });
}

/** nestValues turns dotted keys into the nested document a values JSON Schema describes. */
export function nestValues(flat: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = Object.create(null);
  for (const [key, value] of Object.entries(flat)) {
    if (value === undefined) continue;
    const parts = key.split('.');
    let cursor = out;
    for (const part of parts.slice(0, -1)) {
      const next = Object.hasOwn(cursor, part) ? cursor[part] : undefined;
      if (typeof next === 'object' && next !== null && !Array.isArray(next)) {
        cursor = next as Record<string, unknown>;
      } else {
        const created: Record<string, unknown> = Object.create(null);
        Object.defineProperty(cursor, part, { value: created, enumerable: true, writable: true, configurable: true });
        cursor = created;
      }
    }
    Object.defineProperty(cursor, parts[parts.length - 1] as string, { value, enumerable: true, writable: true, configurable: true });
  }
  return out;
}

/** flattenValues is the inverse: a nested document to dotted keys. Arrays and secret-ref objects are leaves. */
export function flattenValues(nested: Record<string, unknown>, prefix = ''): Record<string, unknown> {
  const out: Record<string, unknown> = Object.create(null);
  for (const [k, v] of Object.entries(nested)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'object' && v !== null && !Array.isArray(v) && parseSecretRef(v) === undefined && !isRedactedSecret(v))
      Object.assign(out, flattenValues(v as Record<string, unknown>, key));
    else out[key] = v;
  }
  return out;
}

// Every schema key is data, including keys that ordinary objects inherit.
export const valueMap = (...sources: Record<string, unknown>[]): Record<string, unknown> => Object.assign(Object.create(null), ...sources);

/** initialValues are the form's starting values: the effective value of every field, secrets as references only. */
export function initialValues(fields: readonly ConfigField[]): Record<string, unknown> {
  const out = valueMap();
  for (const f of fields) {
    const raw = f.effective ? f.effective.value : f.default;
    if (f.secret) {
      const ref = secretRefText(raw);
      out[f.key] = ref ?? '';
    } else out[f.key] = raw ?? '';
  }
  return out;
}

export type SchemaValidator = (values: Record<string, unknown>) => ConfigProblem[];

/**
 * coerceValue reads the text a field holds into the value its type needs. The result is the value, or a problem code
 * when the text is not of the type. An object field rejects arrays as both values and JSON text. Problems omit the input.
 */
export function coerceValue(
  type: ConfigValueType,
  input: unknown,
): { value: unknown } | { problem: 'not-a-number' | 'not-an-integer' | 'not-a-boolean' | 'not-a-duration' | 'not-a-list' | 'not-an-object' } {
  if (input === '' || input === undefined || input === null) return { value: undefined };
  switch (type) {
    case 'integer':
    case 'number': {
      const text = typeof input === 'number' ? input : String(input).trim();
      if (text === '') return { value: undefined };
      const n = Number(text);
      if (!Number.isFinite(n)) return { problem: 'not-a-number' };
      return type === 'integer' && !Number.isSafeInteger(n) ? { problem: 'not-an-integer' } : { value: n };
    }
    case 'boolean':
      if (typeof input === 'boolean') return { value: input };
      return input === 'true' ? { value: true } : input === 'false' ? { value: false } : { problem: 'not-a-boolean' };
    case 'duration':
      return typeof input === 'string' && /^(\d+(\.\d+)?(ns|us|ms|s|m|h|d))+$/.test(input.trim()) ? { value: input.trim() } : { problem: 'not-a-duration' };
    case 'array':
      if (Array.isArray(input)) return { value: input };
      if (typeof input !== 'string') return { problem: 'not-a-list' };
      try {
        const parsed: unknown = JSON.parse(input);
        return Array.isArray(parsed) ? { value: parsed } : { problem: 'not-a-list' };
      } catch {
        return { problem: 'not-a-list' };
      }
    case 'object':
      if (typeof input === 'object') return Array.isArray(input) ? { problem: 'not-an-object' } : { value: input };
      try {
        const parsed: unknown = JSON.parse(String(input));
        return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? { value: parsed } : { problem: 'not-an-object' };
      } catch {
        return { problem: 'not-an-object' };
      }
    default:
      return { value: input };
  }
}

const COERCION_MESSAGE: Record<string, string> = {
  'not-a-number': 'Enter a number.',
  'not-an-integer': 'Enter a whole number.',
  'not-a-boolean': 'Choose true or false.',
  'not-a-duration': 'Enter a duration such as 30s, 5m or 2h.',
  'not-a-list': 'Enter a JSON list.',
  'not-an-object': 'Enter a JSON object.',
};

export type ProblemWords = Partial<Record<string, string>>;

export const ownValue = (values: Record<string, unknown>, key: string) => (Object.hasOwn(values, key) ? values[key] : undefined);

/**
 * typedValues reads every field's text into a typed flat document and collects the coercion problems. A secret field
 * holds a reference or nothing: a string that is not a reference is a problem (code secret-not-a-reference) and is
 * left out of the document, so it can never reach a validator, a plan or a stored draft. Words replace the English
 * defaults (the keys are the problem codes).
 */
export function typedValues(
  fields: readonly ConfigField[],
  text: Record<string, unknown>,
  words: ProblemWords = {},
): { values: Record<string, unknown>; problems: ConfigProblem[] } {
  const values = valueMap();
  const problems: ConfigProblem[] = [];
  for (const f of fields) {
    const input = ownValue(text, f.key);
    if (f.secret) {
      if (input === '' || input === undefined || input === null) continue;
      const ref = secretRefText(input);
      if (ref === undefined)
        problems.push({
          code: 'secret-not-a-reference',
          key: f.key,
          severity: 'error',
          message: words['secret-not-a-reference'] ?? 'A secret field takes a reference (openbao://, env:, file: or stdin), never the secret itself.',
        });
      else values[f.key] = ref;
      continue;
    }
    const result = coerceValue(f.type, input);
    if ('problem' in result)
      problems.push({ code: result.problem, key: f.key, severity: 'error', message: words[result.problem] ?? COERCION_MESSAGE[result.problem] ?? 'Enter a valid value.' });
    else if (result.value !== undefined) values[f.key] = result.value;
  }
  return { values, problems };
}

export type PlannedChange = {
  key: string;
  kind: 'added' | 'changed' | 'removed';
  before?: unknown;
  after?: unknown;
  secret?: true;
};

const byKey = (_: string, value: unknown) =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value;

/** sameValue compares two JSON values; the order of the keys of an object says nothing, the order of a list does. */
export const sameValue = (a: unknown, b: unknown) => JSON.stringify(a, byKey) === JSON.stringify(b, byKey);

/**
 * diffValues lists the changes from the starting values to the edited ones, in field order. A secret change carries
 * redacted records ({ ref, redaction }) of valid references and nothing else, as config/v1/diff and plans do.
 */
export function diffValues(fields: readonly ConfigField[], before: Record<string, unknown>, after: Record<string, unknown>): PlannedChange[] {
  const changes: PlannedChange[] = [];
  const redact = (value: unknown): RedactedSecret | undefined => {
    const ref = secretRefText(value);
    return ref === undefined ? undefined : { ref, redaction: 'redacted' };
  };
  for (const f of fields) {
    const b = ownValue(before, f.key);
    const a = ownValue(after, f.key);
    const had = b !== undefined && b !== '';
    const has = a !== undefined && a !== '';
    if (!had && !has) continue;
    if (had && has && sameValue(b, a)) continue;
    const kind = !had ? 'added' : !has ? 'removed' : 'changed';
    if (f.secret) {
      const change: PlannedChange = { key: f.key, kind, secret: true };
      if (kind !== 'added') change.before = redact(b);
      if (kind !== 'removed') change.after = redact(a);
      changes.push(change);
    } else {
      const change: PlannedChange = { key: f.key, kind };
      if (kind !== 'added') change.before = b;
      if (kind !== 'removed') change.after = a;
      changes.push(change);
    }
  }
  return changes;
}

export type EditEffect = 'takes-effect' | 'overridden' | 'locked';

/**
 * editEffect says what happens to an edit made at editLayer (the layer the form writes, by default the committed
 * project file): it takes effect, it is overridden by a higher layer that currently wins (environment, flags), or the
 * key is locked by the system file and cannot be set at all.
 */
export function editEffect(field: Pick<ConfigField, 'effective' | 'locked'>, editLayer: LayerName = 'committed-project-file'): EditEffect {
  if (field.locked) return 'locked';
  const winner = field.effective?.sourceLayer;
  if (winner !== undefined && layerRank(winner) > layerRank(editLayer)) return 'overridden';
  return 'takes-effect';
}

/** keyOfPointer turns a JSON Pointer into a dotted key: /server/listen becomes server.listen. */
export function keyOfPointer(pointer: string): string {
  return pointer
    .split('/')
    .slice(1)
    .map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'))
    .join('.');
}
