import { describe, expect, test } from 'vitest';
import diffSecret from '../test/fixtures/config/diff-secret-redacted.json' with { type: 'json' };
import explainEnv from '../test/fixtures/config/explain-env-override.json' with { type: 'json' };
import explainLocked from '../test/fixtures/config/explain-locked.json' with { type: 'json' };
import explainSecret from '../test/fixtures/config/explain-secret-redacted.json' with { type: 'json' };
import layerChain from '../test/fixtures/config/layer-full-chain.json' with { type: 'json' };
import planSecret from '../test/fixtures/config/plan-secret-change-redacted.json' with { type: 'json' };
import planUpdate from '../test/fixtures/config/plan-update.json' with { type: 'json' };
import schemaResult from '../test/fixtures/config/schema-result-basic.json' with { type: 'json' };
import valuesSchema from '../test/fixtures/config/values.schema.json' with { type: 'json' };
import {
  buildFields,
  type ConfigSchemaResult,
  coerceValue,
  diffValues,
  type EffectiveEntry,
  editEffect,
  flattenValues,
  initialValues,
  type JsonSchemaNode,
  keyOfPointer,
  LAYER_ORDER,
  layerRank,
  nestValues,
  sameValue,
  typedValues,
} from './config.js';

const schema = schemaResult as unknown as ConfigSchemaResult;
const effective = [explainEnv, explainSecret] as EffectiveEntry[];

describe('layers', () => {
  test('the order is the contract precedence and layerRank follows it', () => {
    expect([...LAYER_ORDER]).toEqual(layerChain.precedence);
    expect(layerRank('built-in-defaults')).toBe(0);
    expect(layerRank('request-parameters')).toBe(6);
    expect(layerRank('environment')).toBeGreaterThan(layerRank('committed-project-file'));
  });
  test('the winner of the contract resolution fixture is the highest candidate layer', () => {
    const top = layerChain.candidates.reduce((a, b) => (layerRank(b.layer as never) > layerRank(a.layer as never) ? b : a));
    expect(top.layer).toBe(layerChain.winner.layer);
  });
});

describe('buildFields', () => {
  const fields = buildFields(schema, valuesSchema as JsonSchemaNode, effective);

  test('one field per key, in key order, with group and name from the dotted key', () => {
    expect(fields.map((f) => f.key)).toEqual(['server.listen', 'retention.reportsDays', 'forge.apiToken']);
    expect(fields[0]).toMatchObject({ group: 'server', name: 'listen', type: 'string', secret: false });
    expect(fields[2]).toMatchObject({ group: 'forge', name: 'apiToken', type: 'secret-ref', secret: true });
  });
  test('the values schema refines the label, description and bounds', () => {
    expect(fields[0]).toMatchObject({ label: 'Listen address', description: 'Where the server listens.', pattern: '^[A-Za-z0-9.-]+:[0-9]{1,5}$' });
    expect(fields[1]).toMatchObject({ label: 'Report retention (days)', minimum: 1, maximum: 3650, requestOverridable: false });
  });
  test('without a values schema the key and the contract description stand in', () => {
    const bare = buildFields(schema);
    expect(bare[0]).toMatchObject({ label: 'server.listen', description: 'Listen address.' });
    expect(bare[1].minimum).toBeUndefined();
  });
  test('the effective entry supplies the source layer and the lock', () => {
    expect(fields[0].effective?.sourceLayer).toBe('environment');
    expect(fields[0].locked).toBe(false);
    const locked = buildFields(schema, undefined, [{ ...explainLocked, key: 'server.listen' } as EffectiveEntry]);
    expect(locked[0].locked).toBe(true);
  });
  test('a key without a dot has no group', () => {
    const one = buildFields({ product: 'p', configSchemaVersion: '1.0.0', keys: [{ key: 'verbose', type: 'boolean', secret: false }] });
    expect(one[0]).toMatchObject({ group: '', name: 'verbose' });
  });
});

describe('values', () => {
  test('nest and flatten are inverses, and a secret reference object stays a leaf', () => {
    const flat = { 'server.listen': 'a:1', 'server.tls.required': true, verbose: false, 'forge.apiToken': 'env:X', 'files.pw': { ref: 'file:a', permissionCheck: true } };
    const nested = nestValues(flat);
    expect(nested).toEqual({
      server: { listen: 'a:1', tls: { required: true } },
      verbose: false,
      forge: { apiToken: 'env:X' },
      files: { pw: { ref: 'file:a', permissionCheck: true } },
    });
    expect(flattenValues(nested)).toEqual(flat);
  });
  test('undefined values are dropped when nesting', () => {
    expect(nestValues({ a: undefined, 'b.c': 1 })).toEqual({ b: { c: 1 } });
  });
  test('initialValues use the effective value, then the default, and a secret only as a reference', () => {
    const fields = buildFields(schema, undefined, effective);
    expect(initialValues(fields)).toEqual({ 'server.listen': '127.0.0.1:8080', 'retention.reportsDays': 90, 'forge.apiToken': 'openbao://kv/example/forge#token' });
    const raw = buildFields(schema, undefined, [{ ...explainSecret, value: 'plain-token-value' } as EffectiveEntry]);
    expect(initialValues(raw)['forge.apiToken']).toBe('');
  });
});

describe('coerceValue', () => {
  test('blank numeric text is absent and unsafe integers are rejected', () => {
    expect(coerceValue('integer', '   ')).toEqual({ value: undefined });
    expect(coerceValue('number', ' \t')).toEqual({ value: undefined });
    expect(coerceValue('integer', '9007199254740993')).toEqual({ problem: 'not-an-integer' });
    expect(coerceValue('integer', Number.MIN_SAFE_INTEGER - 1)).toEqual({ problem: 'not-an-integer' });
    expect(coerceValue('integer', '9007199254740991')).toEqual({ value: Number.MAX_SAFE_INTEGER });
  });

  test.each([
    ['integer', '90', { value: 90 }],
    ['integer', ' 7 ', { value: 7 }],
    ['integer', '1.5', { problem: 'not-an-integer' }],
    ['integer', 'abc', { problem: 'not-a-number' }],
    ['number', '1.5', { value: 1.5 }],
    ['number', 'NaN', { problem: 'not-a-number' }],
    ['boolean', 'true', { value: true }],
    ['boolean', false, { value: false }],
    ['boolean', 'yes', { problem: 'not-a-boolean' }],
    ['duration', '5m', { value: '5m' }],
    ['duration', '1h30m', { value: '1h30m' }],
    ['duration', '5 minutes', { problem: 'not-a-duration' }],
    ['array', '["a","b"]', { value: ['a', 'b'] }],
    ['array', '{"a":1}', { problem: 'not-a-list' }],
    ['array', '[oops', { problem: 'not-a-list' }],
    ['object', '{"a":1}', { value: { a: 1 } }],
    ['object', '[1]', { problem: 'not-an-object' }],
    ['object', 'nope', { problem: 'not-an-object' }],
    ['string', 'anything', { value: 'anything' }],
    ['integer', '', { value: undefined }],
    ['string', undefined, { value: undefined }],
  ])('%s %j', (type, input, want) => {
    expect(coerceValue(type as never, input)).toEqual(want);
  });
});

describe('typedValues', () => {
  const fields = buildFields(schema, valuesSchema as JsonSchemaNode, effective);

  test('object fields reject array defaults and array text', () => {
    const fields = buildFields({ product: 'example', configSchemaVersion: '1', keys: [{ key: 'options', type: 'object', secret: false, default: [] }] });
    const result = typedValues(fields, initialValues(fields));
    expect(result.problems.map((p) => p.code)).toEqual(['not-an-object']);
    expect(result.values).toEqual({});
    for (const input of [[], '[]', ['{}']]) expect(coerceValue('object', input)).toEqual({ problem: 'not-an-object' });
  });

  test('typed values and no problems for a valid form', () => {
    const { values, problems } = typedValues(fields, { 'server.listen': '0.0.0.0:7450', 'retention.reportsDays': '120', 'forge.apiToken': 'bao://kv/a/b#c' });
    expect(problems).toEqual([]);
    expect(values).toEqual({ 'server.listen': '0.0.0.0:7450', 'retention.reportsDays': 120, 'forge.apiToken': 'openbao://kv/a/b#c' });
  });
  test('a type problem names the key and a code, and never the input', () => {
    const { problems } = typedValues(fields, { 'retention.reportsDays': 'CANARY-xyz' });
    expect(problems).toEqual([{ code: 'not-a-number', key: 'retention.reportsDays', severity: 'error', message: 'Enter a number.' }]);
    expect(JSON.stringify(problems)).not.toContain('CANARY');
  });
  test('a raw credential in a secret field is a problem and is left out of the values, never echoed', () => {
    const canary = 'CANARY-hunter2-raw-credential';
    const { values, problems } = typedValues(fields, { 'forge.apiToken': canary });
    expect(problems).toEqual([expect.objectContaining({ code: 'secret-not-a-reference', key: 'forge.apiToken' })]);
    expect(JSON.stringify({ values, problems })).not.toContain(canary);
    expect(values['forge.apiToken']).toBeUndefined();
  });
  test('an empty secret and empty values are simply absent', () => {
    expect(typedValues(fields, { 'forge.apiToken': '', 'retention.reportsDays': '' })).toEqual({ values: {}, problems: [] });
  });
  test('a product replaces the problem words', () => {
    const { problems } = typedValues(fields, { 'retention.reportsDays': 'x' }, { 'not-a-number': 'Entrez un nombre.' });
    expect(problems[0].message).toBe('Entrez un nombre.');
  });
});

describe('diffValues', () => {
  const fields = buildFields(schema, undefined, effective);
  test('the changes list added, changed and removed keys in field order, as the plan contract does', () => {
    const before = { 'server.listen': 'a:1', 'retention.reportsDays': 90 };
    const after = { 'server.listen': 'a:1', 'retention.reportsDays': 120, 'forge.apiToken': 'env:RICE_X' };
    const changes = diffValues(fields, before, after);
    expect(changes).toEqual([
      { key: 'retention.reportsDays', kind: 'changed', before: 90, after: 120 },
      { key: 'forge.apiToken', kind: 'added', secret: true, after: { ref: 'env:RICE_X', redaction: 'redacted' } },
    ]);
    expect(planUpdate.changes.map((c) => c.kind).sort()).toEqual(['added', 'changed', 'removed']);
  });
  test('a removal carries only the before value; nothing changes when nothing differs', () => {
    expect(diffValues(fields, { 'retention.reportsDays': 90 }, {})).toEqual([{ key: 'retention.reportsDays', kind: 'removed', before: 90 }]);
    expect(diffValues(fields, { 'retention.reportsDays': 90 }, { 'retention.reportsDays': 90 })).toEqual([]);
    expect(diffValues(fields, { 'server.listen': '' }, {})).toEqual([]);
  });
  test('a secret change is redacted on both sides, as in the contract plan and diff fixtures', () => {
    const changes = diffValues(fields, { 'forge.apiToken': 'env:RICE_INDEX_DB_PASSWORD' }, { 'forge.apiToken': 'openbao://kv/example/index#db-password' });
    expect(changes).toEqual([
      {
        key: 'forge.apiToken',
        kind: 'changed',
        secret: true,
        before: { ref: 'env:RICE_INDEX_DB_PASSWORD', redaction: 'redacted' },
        after: { ref: 'openbao://kv/example/index#db-password', redaction: 'redacted' },
      },
    ]);
    expect(diffSecret.changes[0]).toMatchObject({ secret: true, kind: 'changed' });
    expect(planSecret.changes.every((c) => 'secret' in c)).toBe(true);
  });
  test('a raw value placed in a secret field never reaches the changes', () => {
    const canary = 'CANARY-raw-in-secret';
    const changes = diffValues(fields, { 'forge.apiToken': 'env:X' }, { 'forge.apiToken': canary });
    expect(JSON.stringify(changes)).not.toContain(canary);
    expect(changes[0].after).toBeUndefined();
  });
});

describe('editEffect', () => {
  test.each([
    ['no effective entry: the edit takes effect', undefined, false, 'takes-effect'],
    ['the default wins: the edit takes effect', 'built-in-defaults', false, 'takes-effect'],
    ['the project file wins: the edit takes effect', 'committed-project-file', false, 'takes-effect'],
    ['the user file wins: the edit takes effect (it is lower)', 'user-file', false, 'takes-effect'],
    ['the environment wins: the edit is overridden', 'environment', false, 'overridden'],
    ['a flag wins: the edit is overridden', 'cli-flags', false, 'overridden'],
    ['a locked key cannot be edited', 'system-or-server-file', true, 'locked'],
  ])('%s', (_n, layer, locked, want) => {
    const effectiveEntry = layer ? ({ sourceLayer: layer } as EffectiveEntry) : undefined;
    expect(editEffect({ effective: effectiveEntry, locked })).toBe(want);
  });
  test('an edit layer can be named', () => {
    expect(editEffect({ effective: { sourceLayer: 'user-file' } as EffectiveEntry, locked: false }, 'built-in-defaults')).toBe('overridden');
  });
});

test('keyOfPointer', () => {
  expect(keyOfPointer('/server/listen')).toBe('server.listen');
  expect(keyOfPointer('')).toBe('');
  expect(keyOfPointer('/a~1b/c~0d')).toBe('a/b.c~d');
});

test('the order of the keys of an object is no change, the order of a list is one', () => {
  expect(sameValue({ a: 1, b: { c: 2, d: [1, 2] } }, { b: { d: [1, 2], c: 2 }, a: 1 })).toBe(true);
  expect(sameValue({ a: [1, 2] }, { a: [2, 1] })).toBe(false);
  expect(sameValue({ a: 1 }, { a: 1, b: undefined })).toBe(true);
  expect(sameValue(undefined, null)).toBe(false);
});
