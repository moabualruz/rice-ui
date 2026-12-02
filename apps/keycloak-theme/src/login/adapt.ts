import { type AuthPasswordPolicy, type AuthProfileField, type KeycloakProfileAttribute, keycloakText, normalizeUserProfile } from '@moabualruz/rice-ui-core/auth';
import type {
  AuthAction,
  AuthLayoutLabels,
  AuthMessage,
  IdentityProviderItem,
  LocaleOption,
  LoginFormLabels,
  LoginIdentifier,
  PasswordPolicyLabels,
  UserProfileFormLabels,
} from '@moabualruz/rice-ui-core/contracts';
import type { I18n } from './i18n';
import type { KcContext } from './KcContext';

// The kcContext adapters: Keycloak's page context and message bundles in, rice-ui component props out. Pure functions,
// unit-tested against Keycloakify's mocks (adapt.test.ts). Every realm string passes through keycloakText.

type Common = KcContext;
type Msg = Pick<I18n, 'msgStr' | 'advancedMsgStr'>;

/** A message key Keycloak may or may not have, as plain text. */
export const text = (i18n: Msg, key: string, ...args: (string | number)[]) => keycloakText(i18n.advancedMsgStr(key, ...args.map(String)));

export const realmName = (kcContext: Common) => keycloakText(kcContext.realm.displayName || kcContext.realm.name);

export function pageMessage(kcContext: Common, options: { hideFieldErrors?: string[] } = {}): AuthMessage | undefined {
  const { message, messagesPerField, isAppInitiatedAction } = kcContext;
  if (!message) return undefined;
  if (message.type === 'warning' && isAppInitiatedAction) return undefined;
  if (options.hideFieldErrors && messagesPerField.existsError(...(options.hideFieldErrors as [string, ...string[]]))) return undefined;
  return { tone: message.type, text: keycloakText(message.summary) };
}

export function attemptedUsername(kcContext: Common, i18n: Msg): { username: string; restart: AuthAction } | undefined {
  const { auth, url } = kcContext;
  if (!auth?.showUsername || auth.showResetCredentials || !auth.attemptedUsername) return undefined;
  return { username: keycloakText(auth.attemptedUsername), restart: { label: text(i18n, 'restartLoginTooltip'), href: url.loginRestartFlowUrl, variant: 'link' } };
}

export function locales(i18n: Pick<I18n, 'enabledLanguages'>): LocaleOption[] {
  return i18n.enabledLanguages.map(({ languageTag, label, href }) => ({ tag: languageTag, label: keycloakText(label), href }));
}

export function identityProviders(social: { providers?: { alias: string; displayName: string; providerId: string; loginUrl: string }[] } | undefined): IdentityProviderItem[] {
  return (social?.providers ?? []).map(({ alias, displayName, providerId, loginUrl }) => ({ alias, displayName: keycloakText(displayName) || alias, providerId, href: loginUrl }));
}

export function identifierOf(realm: { loginWithEmailAllowed: boolean; registrationEmailAsUsername: boolean }, hidden: boolean | undefined): LoginIdentifier {
  if (hidden) return 'none';
  if (!realm.loginWithEmailAllowed) return 'username';
  return realm.registrationEmailAsUsername ? 'email' : 'usernameOrEmail';
}

/** The first field error of the named fields, as plain text. */
export function fieldError(kcContext: Common, ...fields: [string, ...string[]]): string | undefined {
  return kcContext.messagesPerField.existsError(...fields) ? keycloakText(kcContext.messagesPerField.getFirstError(...fields)) : undefined;
}

export function layoutLabels(i18n: Msg): Partial<AuthLayoutLabels> {
  return { signingInAs: text(i18n, 'riceSigningInAs') };
}

export function loginLabels(i18n: Msg): Partial<LoginFormLabels> {
  return {
    username: text(i18n, 'username'),
    email: text(i18n, 'email'),
    usernameOrEmail: text(i18n, 'usernameOrEmail'),
    password: text(i18n, 'password'),
    rememberMe: text(i18n, 'rememberMe'),
    submit: text(i18n, 'doLogIn'),
    submitting: text(i18n, 'riceSubmitting'),
  };
}

export function policyLabels(i18n: Msg): PasswordPolicyLabels {
  return {
    policyHeading: text(i18n, 'ricePolicyHeading'),
    policyLength: text(i18n, 'ricePolicyLength'),
    policyMaxLength: text(i18n, 'ricePolicyMaxLength'),
    policyDigits: text(i18n, 'ricePolicyDigits'),
    policyLowerCase: text(i18n, 'ricePolicyLowerCase'),
    policyUpperCase: text(i18n, 'ricePolicyUpperCase'),
    policySpecialChars: text(i18n, 'ricePolicySpecialChars'),
    policyNotUsername: text(i18n, 'ricePolicyNotUsername'),
    policyNotEmail: text(i18n, 'ricePolicyNotEmail'),
    policyMet: text(i18n, 'ricePolicyMet'),
    policyUnmet: text(i18n, 'ricePolicyUnmet'),
  };
}

export function profileLabels(i18n: Msg, submit: string): Partial<UserProfileFormLabels> {
  return {
    ...policyLabels(i18n),
    submit,
    submitting: text(i18n, 'riceSubmitting'),
    password: text(i18n, 'password'),
    passwordConfirm: text(i18n, 'passwordConfirm'),
    passwordMismatch: text(i18n, 'ricePasswordMismatch'),
    addValue: text(i18n, 'riceAddValue'),
    removeValue: text(i18n, 'riceRemoveValue'),
    choose: text(i18n, 'riceChoose'),
    required: text(i18n, 'riceRequired'),
    lengthMin: text(i18n, 'riceLengthMin'),
    lengthMax: text(i18n, 'riceLengthMax'),
    pattern: text(i18n, 'ricePattern'),
    email: text(i18n, 'riceEmail'),
    uri: text(i18n, 'riceUri'),
    integer: text(i18n, 'riceInteger'),
    number: text(i18n, 'riceNumber'),
    numberMin: text(i18n, 'riceNumberMin'),
    numberMax: text(i18n, 'riceNumberMax'),
    option: text(i18n, 'riceOption'),
    valuesMin: text(i18n, 'riceValuesMin'),
    valuesMax: text(i18n, 'riceValuesMax'),
  };
}

/** Keycloak 26 hands the password policy to the registration and update password pages. */
export function passwordPolicy(kcContext: Common): AuthPasswordPolicy | undefined {
  const policies = (kcContext as { passwordPolicies?: Record<string, number | boolean | undefined> }).passwordPolicies;
  if (!policies) return undefined;
  const result: AuthPasswordPolicy = {};
  for (const key of ['length', 'maxLength', 'digits', 'lowerCase', 'upperCase', 'specialChars'] as const) {
    const value = policies[key];
    if (typeof value === 'number') result[key] = value;
  }
  if (policies.notUsername) result.notUsername = true;
  if (policies.notEmail) result.notEmail = true;
  return result;
}

/** The user profile attributes of the page as form fields, labels resolved through the realm bundles. */
export function profileFields(kcContext: Common, i18n: Msg): AuthProfileField[] {
  const profile = (kcContext as { profile?: { attributesByName: Record<string, KeycloakProfileAttribute> } }).profile;
  if (!profile) return [];
  const fields = normalizeUserProfile(profile.attributesByName, {
    translate: (key) => {
      const value = i18n.advancedMsgStr(key);
      return value === key ? undefined : keycloakText(value);
    },
  });
  // The locale attribute posts the page's language, as Keycloak's own theme does.
  const language = kcContext.locale?.currentLanguageTag;
  return fields.map((field) => (field.name === 'locale' ? { ...field, input: 'hidden', values: language ? [language] : field.values } : field));
}

/** Server errors for each profile field and the password fields. */
export function profileErrors(kcContext: Common, fields: AuthProfileField[]): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const name of [...fields.map((field) => field.name), 'password', 'password-confirm', 'termsAccepted']) {
    const error = fieldError(kcContext, name);
    if (error) errors[name] = error;
  }
  return errors;
}

export function logoutOtherSessions(kcContext: Common): boolean | 'checked' {
  return (kcContext as { logoutOtherSessions?: boolean }).logoutOtherSessions ? 'checked' : true;
}

/** The app-initiated action Cancel, a named submit Keycloak reads as cancel-aia. */
export function cancelAction(kcContext: Common, i18n: Msg): AuthAction[] {
  return kcContext.isAppInitiatedAction ? [{ label: text(i18n, 'doCancel'), name: 'cancel-aia', value: 'true', variant: 'secondary' }] : [];
}

/** A checkbox posted beside the profile (termsAccepted, logout-sessions), as one more profile field. */
export function checkboxField(name: string, label: string, options: { required?: boolean; checked?: boolean } = {}): AuthProfileField {
  return {
    name,
    label,
    required: options.required === true,
    readOnly: false,
    multivalued: true,
    input: 'checkbox',
    options: [{ value: 'on', label }],
    values: options.checked ? ['on'] : [],
    constraints: {},
  };
}
