import { describe, expect, test } from 'vitest';

import { problemFromSchemaError } from './problems.js';

const cases: [string, string, Record<string, unknown>, { code: string; key?: string; message: string }][] = [
  ['/a/b', 'type', { type: 'integer' }, { code: 'schema-type', key: 'a.b', message: 'Must be of type integer.' }],
  ['/a', 'type', { type: ['string', 'null'] }, { code: 'schema-type', key: 'a', message: 'Must be of type string, null.' }],
  ['/n', 'minimum', { limit: 1 }, { code: 'schema-minimum', key: 'n', message: 'Must be at least 1.' }],
  ['/n', 'maximum', { limit: 9 }, { code: 'schema-maximum', key: 'n', message: 'Must be at most 9.' }],
  ['/n', 'exclusiveMinimum', { limit: 0 }, { code: 'schema-exclusive-minimum', key: 'n', message: 'Must be greater than 0.' }],
  ['/n', 'exclusiveMaximum', { limit: 5 }, { code: 'schema-exclusive-maximum', key: 'n', message: 'Must be less than 5.' }],
  ['/n', 'multipleOf', { multipleOf: 5 }, { code: 'schema-multiple-of', key: 'n', message: 'Must be a multiple of 5.' }],
  ['/s', 'minLength', { limit: 2 }, { code: 'schema-min-length', key: 's', message: 'Must be at least 2 characters.' }],
  ['/s', 'maxLength', { limit: 8 }, { code: 'schema-max-length', key: 's', message: 'Must be at most 8 characters.' }],
  ['/l', 'minItems', { limit: 1 }, { code: 'schema-min-items', key: 'l', message: 'Must have at least 1 items.' }],
  ['/l', 'maxItems', { limit: 3 }, { code: 'schema-max-items', key: 'l', message: 'Must have at most 3 items.' }],
  ['/l', 'uniqueItems', {}, { code: 'schema-unique-items', key: 'l', message: 'Items must be unique.' }],
  ['/s', 'pattern', { pattern: '^x$' }, { code: 'schema-pattern', key: 's', message: 'Does not match the required format.' }],
  ['/s', 'format', { format: 'uri' }, { code: 'schema-format', key: 's', message: 'Must be a valid uri.' }],
  ['/s', 'enum', { allowedValues: ['a', 'b'] }, { code: 'schema-enum', key: 's', message: 'Must be one of: a, b.' }],
  ['/s', 'const', { allowedValue: 'x' }, { code: 'schema-const', key: 's', message: 'Must be the fixed value.' }],
  ['/server', 'required', { missingProperty: 'listen' }, { code: 'schema-required', key: 'server.listen', message: 'Is required.' }],
  ['', 'required', { missingProperty: 'server' }, { code: 'schema-required', key: 'server', message: 'Is required.' }],
  ['/a', 'dependentRequired', { missingProperty: 'cert', property: 'tls' }, { code: 'schema-dependent-required', key: 'a.cert', message: 'Is required when tls is set.' }],
  ['', 'additionalProperties', { additionalProperty: 'extra' }, { code: 'schema-additional-properties', key: 'extra', message: 'Unknown setting.' }],
  ['/a', 'unevaluatedProperties', { unevaluatedProperty: 'x' }, { code: 'schema-unevaluated-properties', key: 'a.x', message: 'Unknown setting.' }],
  ['/a/b~1c', 'oneOf', {}, { code: 'schema-one-of', key: 'a.b/c', message: 'Is not valid.' }],
  ['', 'anyOf', {}, { code: 'schema-any-of', message: 'Is not valid.' }],
];

describe('problemFromSchemaError', () => {
  test.each(cases)('%s %s', (instancePath, keyword, params, want) => {
    const got = problemFromSchemaError({ instancePath, keyword, params });
    expect(got).toEqual({ ...want, severity: 'error' });
  });
  test('every code is lowercase kebab-case', () => {
    for (const [instancePath, keyword, params] of cases) expect(problemFromSchemaError({ instancePath, keyword, params }).code).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });
  test('a value passed in params that the schema does not own is not used in the words', () => {
    const got = problemFromSchemaError({ instancePath: '/s', keyword: 'type', params: { type: 'string', data: 'CANARY' } });
    expect(JSON.stringify(got)).not.toContain('CANARY');
  });
});
