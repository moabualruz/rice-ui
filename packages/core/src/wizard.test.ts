import { describe, expect, test } from 'vitest';
import valuesSchema from '../test/fixtures/config/values.schema.json' with { type: 'json' };
import fixture from '../test/fixtures/config/wizard-five-step.json' with { type: 'json' };
import { ajvValidator } from './ajv.js';
import { buildFields, type ConfigProblem, type JsonSchemaNode } from './config.js';
import { configStandardSchema, validateConfig } from './standardSchema.js';
import {
  canAdvance,
  createWizardState,
  isDirty,
  parseDraft,
  shouldConfirmLeave,
  toDraft,
  valuesDiffer,
  type WizardState,
  type WizardStep,
  wizardReducer,
  wizardStatuses,
} from './wizard.js';

const steps = fixture.steps as WizardStep[];
const fields = buildFields(fixture.schema as never, valuesSchema as JsonSchemaNode, fixture.effective as never);
const validator = ajvValidator(valuesSchema as JsonSchemaNode);
const error = (key: string): ConfigProblem => ({ code: 'x', key, message: 'bad', severity: 'error' });
const warn = (key: string): ConfigProblem => ({ code: 'x', key, message: 'hmm', severity: 'warning' });
const fresh = () => createWizardState({ 'server.listen': 'a:1', 'retention.reportsDays': 90 });

test('wizard drafts keep edits to __proto__', () => {
  const key = '__proto__';
  const state = wizardReducer(createWizardState({}), { type: 'set', key, value: 'green' });
  expect(parseDraft(JSON.stringify(toDraft([], state)))?.values[key]).toBe('green');
  expect(valuesDiffer({ [key]: '' }, {})).toBe(false);
});

describe('navigation', () => {
  test('next walks the five steps and finishes on the last', () => {
    let s = fresh();
    for (let i = 1; i < steps.length; i++) {
      s = wizardReducer(s, { type: 'next', steps, problems: [] });
      expect(s).toMatchObject({ index: i, reached: i, finished: false });
    }
    s = wizardReducer(s, { type: 'next', steps, problems: [] });
    expect(s.finished).toBe(true);
    expect(s.index).toBe(4);
  });
  test('next is refused while the current step has an error, and warnings do not block', () => {
    const s = fresh();
    expect(wizardReducer(s, { type: 'next', steps, problems: [error('server.listen')] })).toBe(s);
    expect(canAdvance(steps, s, [error('server.listen')])).toBe(false);
    expect(canAdvance(steps, s, [warn('server.listen')])).toBe(true);
    expect(canAdvance(steps, s, [error('retention.reportsDays')])).toBe(true);
    expect(wizardReducer(s, { type: 'next', steps, problems: [warn('server.listen')] }).index).toBe(1);
  });
  test('back stops at the first step and keeps the values', () => {
    let s = wizardReducer(fresh(), { type: 'next', steps, problems: [] });
    s = wizardReducer(s, { type: 'set', key: 'retention.reportsDays', value: '120' });
    s = wizardReducer(s, { type: 'back' });
    expect(s.index).toBe(0);
    expect(s.values['retention.reportsDays']).toBe('120');
    expect(wizardReducer(s, { type: 'back' })).toBe(s);
  });
  test('go revisits any reached step, and going forward past the reached step needs every step before it clean', () => {
    let s = fresh();
    s = wizardReducer(s, { type: 'next', steps, problems: [] });
    s = wizardReducer(s, { type: 'next', steps, problems: [] });
    expect(s.reached).toBe(2);
    expect(wizardReducer(s, { type: 'go', index: 0, steps, problems: [] }).index).toBe(0);
    const back = wizardReducer(s, { type: 'go', index: 0, steps, problems: [] });
    expect(wizardReducer(back, { type: 'go', index: 2, steps, problems: [] }).index).toBe(2);
    expect(wizardReducer(s, { type: 'go', index: 4, steps, problems: [] })).toMatchObject({ index: 4, reached: 4 });
    expect(wizardReducer(s, { type: 'go', index: 4, steps, problems: [error('server.listen')] })).toBe(s);
    expect(wizardReducer(s, { type: 'go', index: -1, steps, problems: [] })).toBe(s);
    expect(wizardReducer(s, { type: 'go', index: 9, steps, problems: [] })).toBe(s);
  });
  test('Back from the finished review returns to the last step without going one further back', () => {
    const s: WizardState = { ...fresh(), index: 4, reached: 4, finished: true };
    expect(wizardReducer(s, { type: 'back' })).toMatchObject({ index: 4, finished: false });
  });
  test('setting a value after finishing reopens the wizard; setting the same value changes nothing', () => {
    let s: WizardState = { ...fresh(), finished: true };
    expect(wizardReducer(s, { type: 'set', key: 'server.listen', value: 'a:1' })).toBe(s);
    s = wizardReducer(s, { type: 'set', key: 'server.listen', value: 'b:2' });
    expect(s.finished).toBe(false);
  });
  test('reset returns to the first step with the starting values', () => {
    let s = wizardReducer(fresh(), { type: 'set', key: 'server.listen', value: 'z:9' });
    s = wizardReducer(s, { type: 'next', steps, problems: [] });
    expect(wizardReducer(s, { type: 'reset' })).toEqual(fresh());
  });
});

describe('statuses', () => {
  test('current, done, error and upcoming', () => {
    let s = fresh();
    s = wizardReducer(s, { type: 'next', steps, problems: [] });
    s = wizardReducer(s, { type: 'next', steps, problems: [] });
    expect(wizardStatuses(steps, s, [])).toEqual(['done', 'done', 'current', 'upcoming', 'upcoming']);
    expect(wizardStatuses(steps, s, [error('server.listen')])).toEqual(['error', 'done', 'current', 'upcoming', 'upcoming']);
    expect(wizardStatuses(steps, s, [warn('server.listen'), error('forge.apiToken')])).toEqual(['done', 'done', 'current', 'upcoming', 'upcoming']);
  });
});

describe('dirty and the unsaved-changes guard', () => {
  test('a missing value and an empty string are the same; any other difference is dirty', () => {
    expect(valuesDiffer({ a: '' }, {})).toBe(false);
    expect(valuesDiffer({ a: 1 }, { a: '1' })).toBe(true);
    expect(isDirty(fresh())).toBe(false);
    const edited = wizardReducer(fresh(), { type: 'set', key: 'server.listen', value: 'b:2' });
    expect(isDirty(edited)).toBe(true);
    expect(shouldConfirmLeave(edited)).toBe(true);
    expect(shouldConfirmLeave({ ...edited, finished: true })).toBe(false);
    expect(shouldConfirmLeave(fresh())).toBe(false);
  });
});

describe('drafts', () => {
  test('toDraft keeps the step and the edited values, drops unchanged ones, keeps a secret only as a canonical reference', () => {
    let s = createWizardState({ 'server.listen': 'a:1', 'forge.apiToken': '' });
    s = wizardReducer(s, { type: 'set', key: 'server.listen', value: 'b:2' });
    s = wizardReducer(s, { type: 'set', key: 'forge.apiToken', value: 'sops://kv/a/b#c' });
    s = wizardReducer(s, { type: 'next', steps, problems: [] });
    expect(toDraft(fields, s)).toEqual({ version: 1, index: 1, reached: 1, values: { 'server.listen': 'b:2', 'forge.apiToken': 'openbao://kv/a/b#c' } });
  });
  test('a raw credential in a secret field never enters a draft', () => {
    const canary = fixture.invalid['forge.apiToken'];
    let s = createWizardState({ 'forge.apiToken': '' });
    s = wizardReducer(s, { type: 'set', key: 'forge.apiToken', value: canary });
    const text = JSON.stringify(toDraft(fields, s));
    expect(text).not.toContain(canary);
    expect(toDraft(fields, s).values).toEqual({});
  });
  test('parseDraft reads a stored draft back and refuses anything else', () => {
    const d = { version: 1, index: 2, reached: 3, values: { a: 1 } };
    expect(parseDraft(JSON.stringify(d))).toEqual(d);
    for (const bad of [
      null,
      undefined,
      '',
      'not json',
      '[]',
      '"x"',
      JSON.stringify({ ...d, version: 2 }),
      JSON.stringify({ ...d, index: '2' }),
      JSON.stringify({ ...d, values: [] }),
      JSON.stringify({ ...d, values: null }),
    ])
      expect(parseDraft(bad)).toBeUndefined();
  });
  test('restore clamps the step to the list and merges the values over the starting ones', () => {
    const s = wizardReducer(fresh(), { type: 'restore', draft: { version: 1, index: 99, reached: 99, values: { 'server.listen': 'r:1' } }, steps });
    expect(s).toMatchObject({ index: 4, reached: 4 });
    expect(s.values).toEqual({ 'server.listen': 'r:1', 'retention.reportsDays': 90 });
    expect(wizardReducer(fresh(), { type: 'restore', draft: { version: 1, index: -3, reached: -3, values: {} }, steps })).toMatchObject({ index: 0, reached: 0 });
  });
});

describe('the five step golden fixture', () => {
  test('the answers walk the wizard to the expected typed document and plan', () => {
    let s = createWizardState(Object.fromEntries(fields.map((f) => [f.key, f.effective?.value ?? f.default ?? ''])));
    s = { ...s, initial: { ...s.initial, 'forge.apiToken': '' }, values: { ...s.values, 'forge.apiToken': '' } };
    for (const [i, step] of steps.entries()) {
      for (const key of step.keys) if (key in fixture.answers) s = wizardReducer(s, { type: 'set', key, value: (fixture.answers as Record<string, unknown>)[key] });
      const { problems } = validateConfig(fields, s.values, validator);
      s = wizardReducer(s, { type: 'next', steps, problems });
      expect(s.index, `after step ${step.id}`).toBe(Math.min(i + 1, 4));
    }
    expect(s.finished).toBe(true);
    const { values, problems } = validateConfig(fields, s.values, validator);
    expect(problems).toEqual([]);
    expect(values).toEqual(fixture.expected.typed);
  });
  test('the invalid answers stop the wizard on their step and a raw credential is never echoed', () => {
    let s = createWizardState({ 'retention.reportsDays': 90, 'forge.apiToken': '' });
    s = wizardReducer(s, { type: 'next', steps, problems: [] });
    s = wizardReducer(s, { type: 'set', key: 'retention.reportsDays', value: fixture.invalid['retention.reportsDays'] });
    const bad = validateConfig(fields, s.values, validator);
    expect(bad.problems.map((p) => p.code)).toContain('schema-minimum');
    expect(wizardReducer(s, { type: 'next', steps, problems: bad.problems })).toBe(s);
    s = wizardReducer(s, { type: 'set', key: 'forge.apiToken', value: fixture.invalid['forge.apiToken'] });
    const raw = validateConfig(fields, s.values, validator);
    expect(raw.problems.map((p) => p.code)).toContain('secret-not-a-reference');
    expect(JSON.stringify(raw)).not.toContain(fixture.invalid['forge.apiToken']);
  });
});

describe('configStandardSchema', () => {
  const schema = configStandardSchema(fields, validator);
  test('valid text values give the typed document', () => {
    const r = schema['~standard'].validate({ ...fixture.answers, 'server.tls.required': true });
    expect(r).toEqual({ value: expect.objectContaining({ 'retention.reportsDays': 120, 'forge.apiToken': 'openbao://kv/example/forge#token' }) });
  });
  test('invalid values give issues with the key as the path and no echo of the value', () => {
    const r = schema['~standard'].validate({ 'retention.reportsDays': '0', 'forge.apiToken': fixture.invalid['forge.apiToken'] });
    expect('issues' in r && r.issues.map((i) => i.path[0]).sort()).toEqual(['forge.apiToken', 'retention.reportsDays']);
    expect(JSON.stringify(r)).not.toContain(fixture.invalid['forge.apiToken']);
  });
  test('a missing document is validated as empty', () => {
    expect('issues' in schema['~standard'].validate(undefined) || 'value' in schema['~standard'].validate(undefined)).toBe(true);
  });
  test('without a validator only coercion and the secret rules run', () => {
    expect(configStandardSchema(fields)['~standard'].validate({ 'retention.reportsDays': '0' })).toEqual({ value: { 'retention.reportsDays': 0 } });
  });
});
