import type { AuthPasswordPolicy } from './authRealm.js';

// The Keycloak declarative user profile, headless (docs/auth.md). The login theme receives the attributes in its page
// context (`profile.attributesByName`) and the Account REST API returns the same shape (`userProfileMetadata`), so one
// normalization and one validator set serve the theme and the in-app screens on web and native.

/** One attribute as Keycloak sends it (theme context or Account REST metadata). */
export type KeycloakProfileAttribute = {
  name: string;
  displayName?: string;
  required?: boolean;
  readOnly?: boolean;
  multivalued?: boolean;
  value?: string;
  values?: string[];
  autocomplete?: string;
  group?: string | { name: string; displayHeader?: string; displayDescription?: string };
  annotations?: Record<string, unknown>;
  validators?: Record<string, Record<string, unknown> | undefined>;
};

export type KeycloakProfileGroup = { name: string; displayHeader?: string; displayDescription?: string };

export type AuthProfileInput = 'text' | 'textarea' | 'email' | 'tel' | 'url' | 'number' | 'date' | 'datetime-local' | 'select' | 'multiselect' | 'radio' | 'checkbox' | 'hidden';

export type AuthProfileOption = { value: string; label: string };

export type AuthProfileConstraints = {
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  /** The realm's own message for a pattern failure, already translated. */
  patternMessage?: string;
  email?: boolean;
  integer?: { min?: number; max?: number };
  number?: { min?: number; max?: number };
  uri?: boolean;
  options?: string[];
  minValues?: number;
  maxValues?: number;
};

export type AuthProfileField = {
  name: string;
  label: string;
  required: boolean;
  readOnly: boolean;
  multivalued: boolean;
  input: AuthProfileInput;
  options: AuthProfileOption[];
  values: string[];
  placeholder?: string;
  helperBefore?: string;
  helperAfter?: string;
  autoComplete?: string;
  group?: { name: string; header?: string; description?: string };
  constraints: AuthProfileConstraints;
};

export type AuthProfileSection = { group?: AuthProfileField['group']; fields: AuthProfileField[] };

/** Resolves a realm message key or a `${key}` reference into text; return undefined when there is no translation. */
export type AuthTranslate = (key: string) => string | undefined;

const INPUTS = new Set<AuthProfileInput>(['text', 'textarea', 'email', 'tel', 'url', 'number', 'date', 'datetime-local', 'select', 'multiselect', 'radio', 'checkbox', 'hidden']);
// Keycloak's annotation input types and the inputs they become.
const INPUT_ALIASES: Record<string, AuthProfileInput> = {
  'html5-email': 'email',
  'html5-tel': 'tel',
  'html5-url': 'url',
  'html5-number': 'number',
  'html5-range': 'number',
  'html5-date': 'date',
  'html5-datetime-local': 'datetime-local',
  'html5-month': 'text',
  'html5-week': 'text',
  'html5-time': 'text',
  'select-radiobuttons': 'radio',
  'multiselect-checkboxes': 'checkbox',
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** resolveText turns a `${key}` reference through the translator, keeping plain text as it is. */
export function resolveText(value: string | undefined, translate?: AuthTranslate): string | undefined {
  if (value === undefined) return undefined;
  const match = /^\$\{(.+)\}$/.exec(value.trim());
  if (!match?.[1]) return value;
  return translate?.(match[1]) ?? match[1];
}

function numberOf(value: unknown): number | undefined {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
  return Number.isFinite(n) ? n : undefined;
}

function annotation(field: KeycloakProfileAttribute, key: string): string | undefined {
  const value = field.annotations?.[key];
  return typeof value === 'string' ? value : undefined;
}

function constraintsOf(attribute: KeycloakProfileAttribute, translate?: AuthTranslate): AuthProfileConstraints {
  const v = attribute.validators ?? {};
  const c: AuthProfileConstraints = {};
  const length = v.length;
  if (length) {
    const min = numberOf(length.min);
    const max = numberOf(length.max);
    if (min !== undefined) c.minLength = min;
    if (max !== undefined) c.maxLength = max;
  }
  const pattern = v.pattern;
  if (pattern && typeof pattern.pattern === 'string') {
    c.pattern = pattern.pattern;
    const message = typeof pattern['error-message'] === 'string' ? resolveText(`\${${pattern['error-message']}}`, translate) : undefined;
    if (message) c.patternMessage = message;
  }
  if (v.email) c.email = true;
  if (v.uri) c.uri = true;
  for (const [key, target] of [
    ['integer', 'integer'],
    ['double', 'number'],
  ] as const) {
    const range = v[key];
    if (!range) continue;
    const min = numberOf(range.min);
    const max = numberOf(range.max);
    c[target] = { ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}) };
  }
  const options = v.options?.options;
  if (Array.isArray(options)) c.options = options.filter((o): o is string => typeof o === 'string');
  const multivalued = v.multivalued;
  if (multivalued) {
    const min = numberOf(multivalued.min);
    const max = numberOf(multivalued.max);
    if (min !== undefined) c.minValues = min;
    if (max !== undefined) c.maxValues = max;
  }
  return c;
}

function inputOf(attribute: KeycloakProfileAttribute, constraints: AuthProfileConstraints): AuthProfileInput {
  const declared = annotation(attribute, 'inputType');
  if (declared) {
    const mapped = INPUT_ALIASES[declared] ?? (INPUTS.has(declared as AuthProfileInput) ? (declared as AuthProfileInput) : undefined);
    if (mapped) return mapped;
  }
  // Keycloak keeps the person's language in a `locale` attribute; the page's own language choice sets it.
  if (attribute.name === 'locale') return 'hidden';
  if (constraints.options?.length) return attribute.multivalued ? 'multiselect' : 'select';
  if (attribute.name === 'email' || constraints.email) return 'email';
  return 'text';
}

function optionLabel(attribute: KeycloakProfileAttribute, option: string, translate?: AuthTranslate): string {
  const labels = attribute.annotations?.inputOptionLabels;
  if (labels && typeof labels === 'object') {
    const label = (labels as Record<string, unknown>)[option];
    if (typeof label === 'string') return resolveText(label, translate) ?? option;
  }
  const prefix = annotation(attribute, 'inputOptionLabelsI18nPrefix');
  if (prefix) return translate?.(`${prefix}.${option}`) ?? option;
  return option;
}

/** normalizeProfileAttribute turns one Keycloak attribute into the field a form renders. */
export function normalizeProfileAttribute(attribute: KeycloakProfileAttribute, options: { translate?: AuthTranslate; groups?: KeycloakProfileGroup[] } = {}): AuthProfileField {
  const { translate, groups = [] } = options;
  const constraints = constraintsOf(attribute, translate);
  const input = inputOf(attribute, constraints);
  const values = attribute.values ?? (attribute.value !== undefined ? [attribute.value] : []);
  const field: AuthProfileField = {
    name: attribute.name,
    label: resolveText(attribute.displayName, translate) ?? translate?.(attribute.name) ?? attribute.name,
    required: attribute.required === true,
    readOnly: attribute.readOnly === true,
    multivalued: attribute.multivalued === true || input === 'multiselect' || input === 'checkbox',
    input,
    options: (constraints.options ?? []).map((value) => ({ value, label: optionLabel(attribute, value, translate) })),
    values: values.filter((value): value is string => typeof value === 'string'),
    constraints,
  };
  const placeholder = resolveText(annotation(attribute, 'inputTypePlaceholder'), translate);
  if (placeholder) field.placeholder = placeholder;
  const before = resolveText(annotation(attribute, 'inputHelperTextBefore'), translate);
  if (before) field.helperBefore = before;
  const after = resolveText(annotation(attribute, 'inputHelperTextAfter'), translate);
  if (after) field.helperAfter = after;
  if (attribute.autocomplete) field.autoComplete = attribute.autocomplete;
  const group = typeof attribute.group === 'string' ? (groups.find((g) => g.name === attribute.group) ?? { name: attribute.group }) : attribute.group;
  if (group) {
    field.group = { name: group.name };
    const header = resolveText(group.displayHeader, translate);
    if (header) field.group.header = header;
    const description = resolveText(group.displayDescription, translate);
    if (description) field.group.description = description;
  }
  return field;
}

/** normalizeUserProfile normalizes the attributes in their order. */
export function normalizeUserProfile(
  attributes: KeycloakProfileAttribute[] | Record<string, KeycloakProfileAttribute>,
  options: { translate?: AuthTranslate; groups?: KeycloakProfileGroup[] } = {},
): AuthProfileField[] {
  const list = Array.isArray(attributes) ? attributes : Object.values(attributes);
  return list.map((attribute) => normalizeProfileAttribute(attribute, options));
}

/** profileSections groups consecutive fields of one group, the way Keycloak renders group headers. */
export function profileSections(fields: AuthProfileField[]): AuthProfileSection[] {
  const sections: AuthProfileSection[] = [];
  for (const field of fields) {
    if (field.input === 'hidden') continue;
    const last = sections.at(-1);
    if (last && last.group?.name === field.group?.name) last.fields.push(field);
    else sections.push({ ...(field.group ? { group: field.group } : {}), fields: [field] });
  }
  return sections;
}

export type AuthFieldProblem =
  | { code: 'required' }
  | { code: 'length-min'; min: number }
  | { code: 'length-max'; max: number }
  | { code: 'pattern'; message?: string }
  | { code: 'email' }
  | { code: 'uri' }
  | { code: 'integer' }
  | { code: 'number' }
  | { code: 'number-min'; min: number }
  | { code: 'number-max'; max: number }
  | { code: 'option' }
  | { code: 'values-min'; min: number }
  | { code: 'values-max'; max: number };

/**
 * validateProfileField checks values against the field's validators, as Keycloak would on submit, and returns the
 * first problem. The server still decides; this only saves a round trip. Problems carry no value, so nothing typed is
 * echoed into a message.
 */
export function validateProfileField(field: AuthProfileField, values: string[]): AuthFieldProblem | null {
  if (field.readOnly) return null;
  const present = values.filter((value) => value.trim() !== '');
  if (present.length === 0) return field.required ? { code: 'required' } : null;
  const c = field.constraints;
  if (field.multivalued) {
    if (c.minValues !== undefined && present.length < c.minValues) return { code: 'values-min', min: c.minValues };
    if (c.maxValues !== undefined && present.length > c.maxValues) return { code: 'values-max', max: c.maxValues };
  }
  for (const value of present) {
    const length = [...value].length;
    if (c.minLength !== undefined && length < c.minLength) return { code: 'length-min', min: c.minLength };
    if (c.maxLength !== undefined && length > c.maxLength) return { code: 'length-max', max: c.maxLength };
    if (c.pattern !== undefined) {
      let matches = true;
      try {
        matches = new RegExp(c.pattern, 'u').test(value);
      } catch {
        // A pattern this engine cannot compile is left to the server.
      }
      if (!matches) return c.patternMessage ? { code: 'pattern', message: c.patternMessage } : { code: 'pattern' };
    }
    if (c.email && !EMAIL.test(value)) return { code: 'email' };
    if (c.uri && !/^[a-z][a-z0-9+.-]*:\S+$/i.test(value)) return { code: 'uri' };
    for (const [range, kind] of [
      [c.integer, 'integer'],
      [c.number, 'number'],
    ] as const) {
      if (!range) continue;
      const n = Number(value);
      if (!Number.isFinite(n) || (kind === 'integer' && !Number.isSafeInteger(n))) return { code: kind };
      if (range.min !== undefined && n < range.min) return { code: 'number-min', min: range.min };
      if (range.max !== undefined && n > range.max) return { code: 'number-max', max: range.max };
    }
    if (c.options && !c.options.includes(value)) return { code: 'option' };
  }
  return null;
}

export type PasswordPolicyRuleId = 'length' | 'maxLength' | 'digits' | 'lowerCase' | 'upperCase' | 'specialChars' | 'notUsername' | 'notEmail';
export type PasswordPolicyCheck = { id: PasswordPolicyRuleId; count?: number; met: boolean };

const count = (value: string, pattern: RegExp) => (value.match(pattern) ?? []).length;

/**
 * passwordPolicyChecks lists the realm's password rules a person can see while typing, each with whether the text
 * meets it. Password history is server-only and not listed.
 */
export function passwordPolicyChecks(policy: AuthPasswordPolicy | undefined, password: string, identity: { username?: string; email?: string } = {}): PasswordPolicyCheck[] {
  if (!policy) return [];
  const checks: PasswordPolicyCheck[] = [];
  const characters = [...password].length;
  if (policy.length !== undefined) checks.push({ id: 'length', count: policy.length, met: characters >= policy.length });
  if (policy.maxLength !== undefined) checks.push({ id: 'maxLength', count: policy.maxLength, met: characters <= policy.maxLength });
  if (policy.digits !== undefined) checks.push({ id: 'digits', count: policy.digits, met: count(password, /\p{Nd}/gu) >= policy.digits });
  if (policy.lowerCase !== undefined) checks.push({ id: 'lowerCase', count: policy.lowerCase, met: count(password, /\p{Ll}/gu) >= policy.lowerCase });
  if (policy.upperCase !== undefined) checks.push({ id: 'upperCase', count: policy.upperCase, met: count(password, /\p{Lu}/gu) >= policy.upperCase });
  if (policy.specialChars !== undefined) checks.push({ id: 'specialChars', count: policy.specialChars, met: count(password, /[^\p{L}\p{N}\s]/gu) >= policy.specialChars });
  const lower = password.toLowerCase();
  if (policy.notUsername) checks.push({ id: 'notUsername', met: !identity.username || lower !== identity.username.toLowerCase() });
  if (policy.notEmail) checks.push({ id: 'notEmail', met: !identity.email || lower !== identity.email.toLowerCase() });
  return checks;
}

/** profileValues reads the current values of every field into the map a form edits. */
export function profileValues(fields: AuthProfileField[]): Record<string, string[]> {
  return Object.fromEntries(fields.map((field) => [field.name, field.values.length ? [...field.values] : ['']]));
}
