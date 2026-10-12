import { describe, expect, test } from 'vitest';
import schema from '../test/fixtures/config/values.schema.json' with { type: 'json' };
import { ajvValidator } from './ajv.js';
import { cfworkerValidator } from './cfworker.js';
import type { JsonSchemaNode, SchemaValidator } from './config.js';

const engines: [string, (s: JsonSchemaNode) => SchemaValidator][] = [
  ['ajv 8.20.0', ajvValidator],
  ['@cfworker/json-schema 4.1.1', cfworkerValidator],
];

const base = { 'server.listen': '127.0.0.1:7450' };
const cases: [string, Record<string, unknown>, { code: string; key: string }[]][] = [
  ['a valid document', { ...base, 'retention.reportsDays': 90, 'report.format': 'json', 'server.tls.required': true }, []],
  ['a missing required property', { 'server.tls.required': true }, [{ code: 'schema-required', key: 'server.listen' }]],
  ['a wrong type', { ...base, 'retention.reportsDays': 'ninety' }, [{ code: 'schema-type', key: 'retention.reportsDays' }]],
  ['below the minimum', { ...base, 'retention.reportsDays': 0 }, [{ code: 'schema-minimum', key: 'retention.reportsDays' }]],
  ['above the maximum', { ...base, 'retention.reportsDays': 99999 }, [{ code: 'schema-maximum', key: 'retention.reportsDays' }]],
  ['a value outside the enum', { ...base, 'report.format': 'pdf' }, [{ code: 'schema-enum', key: 'report.format' }]],
  ['a pattern mismatch', { 'server.listen': 'no port here' }, [{ code: 'schema-pattern', key: 'server.listen' }]],
  ['an unknown setting', { ...base, 'extra.setting': 1 }, [{ code: 'schema-additional-properties', key: 'extra' }]],
  [
    'two problems at once',
    { 'server.listen': 'x', 'retention.reportsDays': 0 },
    [
      { code: 'schema-pattern', key: 'server.listen' },
      { code: 'schema-minimum', key: 'retention.reportsDays' },
    ],
  ],
];

describe.each(engines)('%s', (_name, make) => {
  const validate = make(schema as JsonSchemaNode);
  test.each(cases)('%s', (_n, values, want) => {
    const got = validate(values).map((p) => ({ code: p.code, key: p.key }));
    expect(got.sort((a, b) => a.code.localeCompare(b.code))).toEqual([...want].sort((a, b) => a.code.localeCompare(b.code)));
  });

  test('problems are errors with words and never echo the value that failed', () => {
    const canary = 'CANARY-8f3a-never-echoed';
    const problems = validate({ 'server.listen': canary, 'report.format': canary, 'retention.reportsDays': canary, 'forge.apiToken': 123 });
    expect(problems.length).toBeGreaterThan(0);
    for (const p of problems) {
      expect(p.severity).toBe('error');
      expect(p.message).toMatch(/\S/);
      expect(JSON.stringify(p)).not.toContain(canary);
    }
  });

  test('draft 2020-12 keywords work: $defs, prefixItems, dependentRequired and unevaluatedProperties', () => {
    const v = make({
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      type: 'object',
      $defs: { port: { type: 'integer', minimum: 1, maximum: 65535 } },
      properties: {
        port: { $ref: '#/$defs/port' },
        pair: { type: 'array', prefixItems: [{ type: 'string' }, { type: 'integer' }], items: false },
        tls: { type: 'boolean' },
        cert: { type: 'string' },
      },
      dependentRequired: { tls: ['cert'] },
      unevaluatedProperties: false,
    } as JsonSchemaNode);
    expect(v({ port: 8080, pair: ['a', 1] })).toEqual([]);
    expect(v({ port: 0 }).map((p) => p.code)).toEqual(['schema-minimum']);
    expect(
      v({ pair: [1, 'a'] })
        .map((p) => p.code)
        .sort(),
    ).toEqual(['schema-type', 'schema-type']);
    expect(v({ pair: ['a', 1, 'extra'] }).length).toBeGreaterThan(0);
    expect(v({ tls: true }).map((p) => p.code)).toEqual(['schema-dependent-required']);
    expect(v({ surprise: 1 }).map((p) => p.code)).toEqual(['schema-unevaluated-properties']);
  });
});

describe.each(engines)('%s messages', (_name, make) => {
  const validate = make(schema as JsonSchemaNode);
  test('the words come from the keyword and the schema, with the allowed values and limits', () => {
    const messages = Object.fromEntries(validate({ 'server.listen': 'x', 'retention.reportsDays': 0, 'report.format': 'pdf' }).map((p) => [p.key, p.message]));
    expect(messages).toEqual({
      'server.listen': 'Does not match the required format.',
      'retention.reportsDays': 'Must be at least 1.',
      'report.format': 'Must be one of: json, html, text.',
    });
    expect(validate({ 'retention.reportsDays': 'x', 'server.listen': 'a:1' })[0]?.message).toBe('Must be of type integer.');
  });
});
