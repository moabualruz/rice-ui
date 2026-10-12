// A Standard Schema (https://standardschema.dev, spec v1) over a ConfigForm: the typed values of the fields checked by
// the product's JSON Schema validator. It lets a product that builds its own form with @tanstack/react-form (which takes
// a Standard Schema directly) or react-hook-form (through @hookform/resolvers/standard-schema) reuse the same
// coercion, secret and schema rules as ConfigForm. Headless.
import type { ConfigField, ConfigProblem, ProblemWords, SchemaValidator } from './config.js';
import { typedValues } from './config.js';

export type StandardIssue = { message: string; path: readonly string[] };
export type StandardResult = { value: Record<string, unknown> } | { issues: readonly StandardIssue[] };
export type StandardSchema = {
  readonly '~standard': {
    readonly version: 1;
    readonly vendor: 'rice-ui';
    validate(value: unknown): StandardResult;
  };
};

/** validateConfig runs coercion, the secret rules and the schema validator over the text values of the fields. */
export function validateConfig(
  fields: readonly ConfigField[],
  text: Record<string, unknown>,
  validator?: SchemaValidator,
  words?: ProblemWords,
): { values: Record<string, unknown>; problems: ConfigProblem[] } {
  const typed = typedValues(fields, text, words);
  const bad = new Set(typed.problems.map((p) => p.key));
  // Schema problems on a key that already failed coercion are the same fault twice.
  const schema = validator ? validator(typed.values).filter((p) => p.key === undefined || !bad.has(p.key)) : [];
  return { values: typed.values, problems: [...typed.problems, ...schema] };
}

export function configStandardSchema(fields: readonly ConfigField[], validator?: SchemaValidator, words?: ProblemWords): StandardSchema {
  return {
    '~standard': {
      version: 1,
      vendor: 'rice-ui',
      validate(value) {
        const { values, problems } = validateConfig(fields, (value ?? {}) as Record<string, unknown>, validator, words);
        const errors = problems.filter((p) => p.severity === 'error');
        return errors.length > 0 ? { issues: errors.map((p) => ({ message: p.message, path: p.key ? [p.key] : [] })) } : { value: values };
      },
    },
  };
}
