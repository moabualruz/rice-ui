// The ajv 8.20.0 engine for ConfigForm validation (JSON Schema draft 2020-12). Import it from
// @moabualruz/rice-ui-core/ajv so the 37 kB gzip (browser) it costs is paid only by a product that uses it.
//
// Two limits to know before choosing it. ajv compiles a schema into JavaScript with `new Function`, so a page whose
// Content Security Policy forbids 'unsafe-eval' cannot use it; and the engine must be proven on Hermes before a native
// product relies on it. The sibling @moabualruz/rice-ui-core/cfworker engine has neither limit; docs/forms.md has the
// measurements and the decision.
import Ajv2020 from 'ajv/dist/2020.js';
import type { JsonSchemaNode, SchemaValidator } from './config.js';
import { nestValues } from './config.js';
import { problemFromSchemaError } from './problems.js';

/** ajvValidator compiles the product's values schema once and returns a function from the flat typed values to problems. */
export function ajvValidator(schema: JsonSchemaNode): SchemaValidator {
  // format is an annotation in 2020-12 unless an application asks otherwise, so formats are not asserted here.
  const ajv = new Ajv2020({ allErrors: true, strict: false, verbose: false, validateFormats: false });
  const validate = ajv.compile(schema);
  return (values) => {
    if (validate(nestValues(values))) return [];
    return (validate.errors ?? []).map((e) => problemFromSchemaError({ instancePath: e.instancePath, keyword: e.keyword, params: e.params as Record<string, unknown> }));
  };
}
