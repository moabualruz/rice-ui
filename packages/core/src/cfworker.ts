// The @cfworker/json-schema 4.1.1 engine for ConfigForm validation (draft 2020-12). It does not generate code, so it
// runs under a strict Content Security Policy and on engines without `new Function`. Import it from
// @moabualruz/rice-ui-core/cfworker. 5.7 kB gzip against 37 kB for ajv (docs/forms.md).
//
// cfworker reports a tree of errors (a wrapper such as `properties` or `$ref` for every failing child, and a `false`
// entry for each property a closed schema refuses). This adapter keeps the assertion keywords, which are the ones a
// person can act on, and reads their parameters back from the schema; the supported set is listed in LEAF below and
// the validators test runs the same corpus through ajv and through this adapter.
import { Validator } from '@cfworker/json-schema';
import type { ConfigProblem, JsonSchemaNode, SchemaValidator } from './config.js';
import { keyOfPointer, nestValues } from './config.js';
import { problemFromSchemaError } from './problems.js';

const LEAF = new Set([
  'type',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'minLength',
  'maxLength',
  'minItems',
  'maxItems',
  'uniqueItems',
  'pattern',
  'format',
  'enum',
  'const',
  'required',
]);
const CLOSED = new Set(['additionalProperties', 'unevaluatedProperties']);

type Node = Record<string, unknown>;

// schemaAt walks a keyword location from the root, following a $ref when the path crosses one.
function schemaAt(root: JsonSchemaNode, keywordLocation: string): Node | undefined {
  const parts = keywordLocation
    .replace(/^#\/?/, '')
    .split('/')
    .filter(Boolean)
    .map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'));
  let node: unknown = root;
  for (const part of parts) {
    if (typeof node !== 'object' || node === null) return undefined;
    const record = node as Node;
    if (part === '$ref' && typeof record.$ref === 'string') {
      let target: unknown = root;
      for (const seg of record.$ref.replace(/^#\/?/, '').split('/').filter(Boolean)) target = typeof target === 'object' && target !== null ? (target as Node)[seg] : undefined;
      node = target;
    } else node = record[part];
  }
  return typeof node === 'object' && node !== null ? (node as Node) : undefined;
}

const pointerOf = (instanceLocation: string) => instanceLocation.replace(/^#/, '');
const lastSegment = (instanceLocation: string) => keyOfPointer(pointerOf(instanceLocation)).split('.').pop() ?? '';
// withoutKeyword drops the trailing keyword from a keyword location (a function, so no replacement pattern applies).
const withoutKeyword = (keywordLocation: string, keyword: string) => (keywordLocation.endsWith(`/${keyword}`) ? keywordLocation.slice(0, -(keyword.length + 1)) : keywordLocation);

function instanceAt(document: unknown, instanceLocation: string): unknown {
  let node = document;
  for (const part of pointerOf(instanceLocation).split('/').filter(Boolean)) node = typeof node === 'object' && node !== null ? (node as Node)[part] : undefined;
  return node;
}

export function cfworkerValidator(schema: JsonSchemaNode): SchemaValidator {
  const validator = new Validator(schema as never, '2020-12', false);
  return (values) => {
    const document = nestValues(values);
    const result = validator.validate(document);
    if (result.valid) return [];
    const problems: ConfigProblem[] = [];
    const unevaluated: ConfigProblem[] = [];
    let closedBy = '';
    let closedNode: Node | undefined;
    for (const e of result.errors) {
      const keyword = e.keyword;
      if (CLOSED.has(keyword)) {
        closedBy = keyword;
        closedNode = schemaAt(schema, withoutKeyword(e.keywordLocation, keyword));
        continue;
      }
      if (keyword === 'false') {
        // cfworker also reports the properties of a failed subschema as refused; a property the schema declares is not unknown.
        if ((closedNode?.properties as Node | undefined)?.[lastSegment(e.instanceLocation)] !== undefined) continue;
        const target = closedBy === 'unevaluatedProperties' ? unevaluated : problems;
        const name = lastSegment(e.instanceLocation);
        target.push(
          problemFromSchemaError({
            instancePath: pointerOf(e.instanceLocation).split('/').slice(0, -1).join('/'),
            keyword: closedBy || 'additionalProperties',
            params: { additionalProperty: name, unevaluatedProperty: name },
          }),
        );
        continue;
      }
      if (keyword === 'dependentRequired') {
        // cfworker's keywordLocation misspells the keyword ("dependantRequired"), so the schema node is the instance's own.
        const node = schemaAt(schema, withoutKeyword(e.keywordLocation, 'dependantRequired'));
        const instance = instanceAt(document, e.instanceLocation) as Node | undefined;
        const rules = (node?.dependentRequired ?? {}) as Record<string, string[]>;
        for (const [property, needed] of Object.entries(rules)) {
          if (instance && property in instance)
            for (const name of needed)
              if (!(name in instance)) problems.push(problemFromSchemaError({ instancePath: pointerOf(e.instanceLocation), keyword, params: { missingProperty: name, property } }));
        }
        continue;
      }
      if (!LEAF.has(keyword)) continue;
      const node = schemaAt(schema, withoutKeyword(e.keywordLocation, keyword));
      const value = node?.[keyword];
      if (keyword === 'required' && Array.isArray(value)) {
        const instance = instanceAt(document, e.instanceLocation) as Node | undefined;
        for (const name of value as string[])
          if (!instance || !(name in instance)) problems.push(problemFromSchemaError({ instancePath: pointerOf(e.instanceLocation), keyword, params: { missingProperty: name } }));
        continue;
      }
      const params: Record<string, unknown> = {};
      if (keyword === 'type') params.type = value;
      else if (keyword === 'enum') params.allowedValues = value;
      else if (keyword === 'format') params.format = value;
      else if (keyword === 'multipleOf') params.multipleOf = value;
      else params.limit = value;
      problems.push(problemFromSchemaError({ instancePath: pointerOf(e.instanceLocation), keyword, params }));
    }
    // cfworker does not mark properties of a failed subschema as evaluated, so an unevaluatedProperties report next to
    // other problems is noise; it is kept only when it is the only thing wrong.
    const all = problems.length === 0 ? unevaluated : problems;
    const seen = new Set<string>();
    return all.filter((p) => {
      const id = `${p.code}|${p.key ?? ''}|${p.message}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  };
}
