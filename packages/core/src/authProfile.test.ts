// biome-ignore-all lint/suspicious/noTemplateCurlyInString: Keycloak message references are the literal text ${key}
import { describe, expect, test } from 'vitest';
import {
  type AuthProfileField,
  type KeycloakProfileAttribute,
  normalizeProfileAttribute,
  normalizeUserProfile,
  passwordPolicyChecks,
  profileSections,
  profileValues,
  resolveText,
  validateProfileField,
} from './authProfile.js';

const messages: Record<string, string> = {
  firstName: 'First name',
  'profile.attributes.color': 'Favourite colour',
  'colors.red': 'Red',
  userMetadata: 'User metadata',
  badCode: 'Use letters only',
};
const translate = (key: string) => messages[key];

// The Account REST metadata shape, read from Keycloak 26.8.2 (docs/auth.md).
const username: KeycloakProfileAttribute = {
  name: 'username',
  displayName: '${username}',
  required: true,
  readOnly: true,
  validators: { length: { min: 3, max: 255, 'ignore.empty.value': true }, multivalued: { max: '1' } },
  multivalued: false,
};

describe('normalizeProfileAttribute', () => {
  test('resolves display names, annotations, groups and validators', () => {
    const field = normalizeProfileAttribute(
      {
        name: 'color',
        displayName: '${profile.attributes.color}',
        required: true,
        validators: { options: { options: ['red', 'blue'] }, pattern: { pattern: '^[a-z]+$', 'error-message': 'badCode' } },
        annotations: { inputType: 'select-radiobuttons', inputOptionLabelsI18nPrefix: 'colors', inputHelperTextBefore: 'Pick one', inputTypePlaceholder: '${missing}' },
        group: 'meta',
        autocomplete: 'off',
        values: ['red'],
      },
      { translate, groups: [{ name: 'meta', displayHeader: '${userMetadata}', displayDescription: 'Plain words' }] },
    );
    expect(field).toEqual({
      name: 'color',
      label: 'Favourite colour',
      required: true,
      readOnly: false,
      multivalued: false,
      input: 'radio',
      options: [
        { value: 'red', label: 'Red' },
        { value: 'blue', label: 'blue' },
      ],
      values: ['red'],
      placeholder: 'missing',
      helperBefore: 'Pick one',
      autoComplete: 'off',
      group: { name: 'meta', header: 'User metadata', description: 'Plain words' },
      constraints: { options: ['red', 'blue'], pattern: '^[a-z]+$', patternMessage: 'Use letters only' },
    });
  });

  test('derives inputs from validators and annotations', () => {
    expect(normalizeProfileAttribute({ name: 'email' }).input).toBe('email');
    expect(normalizeProfileAttribute({ name: 'locale' }).input).toBe('hidden');
    expect(normalizeProfileAttribute({ name: 'locale', annotations: { inputType: 'select' }, validators: { options: { options: ['en'] } } }).input).toBe('select');
    expect(normalizeProfileAttribute({ name: 'tags', multivalued: true, validators: { options: { options: ['a'] } } }).input).toBe('multiselect');
    expect(normalizeProfileAttribute({ name: 'x', annotations: { inputType: 'html5-tel' } }).input).toBe('tel');
    expect(normalizeProfileAttribute({ name: 'x', annotations: { inputType: 'textarea' } }).input).toBe('textarea');
    expect(normalizeProfileAttribute({ name: 'x', annotations: { inputType: 'unknown' } }).input).toBe('text');
    const boxes = normalizeProfileAttribute({
      name: 'x',
      annotations: { inputType: 'multiselect-checkboxes', inputOptionLabels: { a: '${colors.red}', b: 7 } },
      validators: { options: { options: ['a', 'b'] } },
    });
    expect([boxes.input, boxes.multivalued, boxes.options]).toEqual([
      'checkbox',
      true,
      [
        { value: 'a', label: 'colors.red' },
        { value: 'b', label: 'b' },
      ],
    ]);
    const translated = normalizeProfileAttribute(
      { name: 'x', annotations: { inputOptionLabels: { a: '${colors.red}' } }, validators: { options: { options: ['a'] } } },
      { translate },
    );
    expect(translated.options).toEqual([{ value: 'a', label: 'Red' }]);
    const ranges = normalizeProfileAttribute({
      name: 'age',
      value: '4',
      validators: { integer: { min: '1', max: 9 }, double: { min: 'x' }, uri: {}, email: {}, multivalued: { min: 1, max: '2' } },
    });
    expect(ranges.constraints).toEqual({ integer: { min: 1, max: 9 }, number: {}, uri: true, email: true, minValues: 1, maxValues: 2 });
    expect(ranges.values).toEqual(['4']);
    expect(normalizeProfileAttribute({ name: 'firstName', group: { name: 'g' } }, { translate })).toMatchObject({ label: 'First name', group: { name: 'g' } });
    expect(normalizeProfileAttribute({ name: 'x', group: 'unknown-group' }).group).toEqual({ name: 'unknown-group' });
  });
});

test('normalizeUserProfile keeps order from an array or a record, and sections group consecutive fields', () => {
  const fields = normalizeUserProfile({
    username,
    email: { name: 'email' },
    a: { name: 'a', group: 'g' },
    b: { name: 'b', group: 'g' },
    h: { name: 'h', annotations: { inputType: 'hidden' } },
  });
  expect(fields.map((f) => f.name)).toEqual(['username', 'email', 'a', 'b', 'h']);
  expect(profileSections(fields).map((s) => [s.group?.name, s.fields.map((f) => f.name)])).toEqual([
    [undefined, ['username', 'email']],
    ['g', ['a', 'b']],
  ]);
  expect(normalizeUserProfile([username])[0]?.label).toBe('username');
  expect(profileValues(fields)).toMatchObject({ username: [''], email: [''] });
});

test('resolveText keeps plain text and resolves references', () => {
  expect(resolveText(undefined)).toBeUndefined();
  expect(resolveText('Plain')).toBe('Plain');
  expect(resolveText('${firstName}', translate)).toBe('First name');
  expect(resolveText('${nope}', translate)).toBe('nope');
});

describe('validateProfileField', () => {
  const field = (constraints: AuthProfileField['constraints'], extra: Partial<AuthProfileField> = {}): AuthProfileField => ({
    name: 'f',
    label: 'F',
    required: false,
    readOnly: false,
    multivalued: false,
    input: 'text',
    options: [],
    values: [],
    constraints,
    ...extra,
  });
  test('integer validation rejects values that round before the range check', () => {
    expect(validateProfileField(field({ integer: {} }), ['9007199254740993'])).toEqual({ code: 'integer' });
  });
  test('reports the first problem with its bound and never the value', () => {
    expect(validateProfileField(field({}, { required: true }), [' '])).toEqual({ code: 'required' });
    expect(validateProfileField(field({}), [''])).toBeNull();
    expect(validateProfileField(field({ minLength: 3 }, { readOnly: true }), ['a'])).toBeNull();
    expect(validateProfileField(field({ minLength: 3 }), ['ab'])).toEqual({ code: 'length-min', min: 3 });
    expect(validateProfileField(field({ maxLength: 2 }), ['abc'])).toEqual({ code: 'length-max', max: 2 });
    expect(validateProfileField(field({ pattern: '^a' }), ['b'])).toEqual({ code: 'pattern' });
    expect(validateProfileField(field({ pattern: '^a', patternMessage: 'Starts with a' }), ['b'])).toEqual({ code: 'pattern', message: 'Starts with a' });
    expect(validateProfileField(field({ pattern: '(' }), ['b'])).toBeNull();
    expect(validateProfileField(field({ email: true }), ['nope'])).toEqual({ code: 'email' });
    expect(validateProfileField(field({ uri: true }), ['nope'])).toEqual({ code: 'uri' });
    expect(validateProfileField(field({ uri: true }), ['https://x.test'])).toBeNull();
    expect(validateProfileField(field({ integer: { min: 1, max: 5 } }), ['2.5'])).toEqual({ code: 'integer' });
    expect(validateProfileField(field({ integer: { min: 1, max: 5 } }), ['0'])).toEqual({ code: 'number-min', min: 1 });
    expect(validateProfileField(field({ number: { max: 5 } }), ['5.5'])).toEqual({ code: 'number-max', max: 5 });
    expect(validateProfileField(field({ number: {} }), ['x'])).toEqual({ code: 'number' });
    expect(validateProfileField(field({ options: ['a'] }), ['b'])).toEqual({ code: 'option' });
    expect(validateProfileField(field({ minValues: 2 }, { multivalued: true }), ['a'])).toEqual({ code: 'values-min', min: 2 });
    expect(validateProfileField(field({ maxValues: 1 }, { multivalued: true }), ['a', 'b'])).toEqual({ code: 'values-max', max: 1 });
    expect(validateProfileField(field({ minLength: 1, email: true }), ['a@b.test'])).toBeNull();
  });
});

test('passwordPolicyChecks lists the visible rules', () => {
  expect(passwordPolicyChecks(undefined, 'x')).toEqual([]);
  const checks = passwordPolicyChecks(
    { length: 8, maxLength: 12, digits: 1, lowerCase: 1, upperCase: 1, specialChars: 1, notUsername: true, notEmail: true, passwordHistory: 3 },
    'Alice',
    { username: 'alice', email: 'a@b.test' },
  );
  expect(checks).toEqual([
    { id: 'length', count: 8, met: false },
    { id: 'maxLength', count: 12, met: true },
    { id: 'digits', count: 1, met: false },
    { id: 'lowerCase', count: 1, met: true },
    { id: 'upperCase', count: 1, met: true },
    { id: 'specialChars', count: 1, met: false },
    { id: 'notUsername', met: false },
    { id: 'notEmail', met: true },
  ]);
  expect(passwordPolicyChecks({ notUsername: true, notEmail: true }, 'x').every((c) => c.met)).toBe(true);
});
