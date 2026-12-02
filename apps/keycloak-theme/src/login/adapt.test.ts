import { describe, expect, test } from 'vitest';
import { getKcContextMock, keys } from '../test/mock';
import {
  attemptedUsername,
  cancelAction,
  checkboxField,
  fieldError,
  identifierOf,
  identityProviders,
  locales,
  logoutOtherSessions,
  pageMessage,
  passwordPolicy,
  profileErrors,
  profileFields,
  profileLabels,
  realmName,
} from './adapt';

describe('kcContext adapters', () => {
  test('the realm name and the page message are plain text', () => {
    const kcContext = getKcContextMock({
      pageId: 'login.ftl',
      overrides: { realm: { displayName: '<b>Rice</b> &amp; Co' }, message: { type: 'error', summary: 'Bad <i>input</i>' } },
    });
    expect(realmName(kcContext)).toBe('Rice & Co');
    expect(pageMessage(kcContext)).toEqual({ tone: 'error', text: 'Bad input' });
    expect(pageMessage({ ...kcContext, message: { type: 'warning', summary: 'x' }, isAppInitiatedAction: true })).toBeUndefined();
    expect(pageMessage({ ...kcContext, message: undefined })).toBeUndefined();
  });

  test('a field error replaces the page message when asked', () => {
    const kcContext = getKcContextMock({ pageId: 'login.ftl', overrides: { message: { type: 'error', summary: 'Invalid username or password.' } } });
    const withError = { ...kcContext, messagesPerField: { ...kcContext.messagesPerField, existsError: () => true, getFirstError: () => 'Invalid username or password.' } };
    expect(pageMessage(withError, { hideFieldErrors: ['username', 'password'] })).toBeUndefined();
    expect(fieldError(withError, 'username', 'password')).toBe('Invalid username or password.');
    expect(fieldError(kcContext, 'username')).toBeUndefined();
  });

  test('identifier follows login with email and email as username', () => {
    expect(identifierOf({ loginWithEmailAllowed: true, registrationEmailAsUsername: false }, false)).toBe('usernameOrEmail');
    expect(identifierOf({ loginWithEmailAllowed: true, registrationEmailAsUsername: true }, false)).toBe('email');
    expect(identifierOf({ loginWithEmailAllowed: false, registrationEmailAsUsername: false }, false)).toBe('username');
    expect(identifierOf({ loginWithEmailAllowed: true, registrationEmailAsUsername: false }, true)).toBe('none');
  });

  test('providers, locales and the attempted username map to component props', () => {
    expect(identityProviders({ providers: [{ alias: 'gh', displayName: 'Git<b>Hub</b>', providerId: 'github', loginUrl: '/broker/gh' }] })).toEqual([
      { alias: 'gh', displayName: 'GitHub', providerId: 'github', href: '/broker/gh' },
    ]);
    expect(identityProviders(undefined)).toEqual([]);
    expect(locales({ enabledLanguages: [{ languageTag: 'ar', label: 'عربي', href: '/x?kc_locale=ar' }] } as never)).toEqual([
      { tag: 'ar', label: 'عربي', href: '/x?kc_locale=ar' },
    ]);
    const kcContext = getKcContextMock({ pageId: 'login-password.ftl', overrides: { auth: { showUsername: true, showResetCredentials: false, attemptedUsername: 'alice' } } });
    expect(attemptedUsername(kcContext, keys)).toEqual({ username: 'alice', restart: { label: 'restartLoginTooltip', href: kcContext.url.loginRestartFlowUrl, variant: 'link' } });
    expect(attemptedUsername({ ...kcContext, auth: { showUsername: false } }, keys)).toBeUndefined();
  });

  test('the registration profile, its errors and the password policy', () => {
    const kcContext = getKcContextMock({ pageId: 'register.ftl', overrides: { passwordPolicies: { length: 10, digits: 1, notUsername: true } } as never });
    const fields = profileFields(kcContext, keys);
    expect(fields.map((field) => field.name)).toEqual(expect.arrayContaining(['username', 'email', 'firstName', 'lastName']));
    expect(passwordPolicy(kcContext)).toEqual({ length: 10, digits: 1, notUsername: true });
    expect(passwordPolicy(getKcContextMock({ pageId: 'login.ftl' }))).toBeUndefined();
    expect(profileErrors(kcContext, fields)).toEqual({});
    const failing = {
      ...kcContext,
      messagesPerField: { ...kcContext.messagesPerField, existsError: (name: string) => name === 'email', getFirstError: () => 'Invalid email address.' },
    };
    expect(profileErrors(failing, fields)).toEqual({ email: 'Invalid email address.' });
    expect(profileFields(getKcContextMock({ pageId: 'login.ftl' }), keys)).toEqual([]);
    const withLocale = getKcContextMock({
      pageId: 'register.ftl',
      overrides: {
        locale: { currentLanguageTag: 'de' },
        profile: { attributesByName: { locale: { name: 'locale', required: false, readOnly: false, validators: {}, annotations: {} } } },
      } as never,
    });
    expect(profileFields(withLocale, keys).find((field) => field.name === 'locale')).toMatchObject({ input: 'hidden', values: ['de'] });
    expect(profileLabels(keys, 'Register')).toMatchObject({ submit: 'Register', lengthMin: 'riceLengthMin', policyLength: 'ricePolicyLength' });
  });

  test('checkbox fields, logout other sessions and the app-initiated cancel', () => {
    expect(checkboxField('termsAccepted', 'I accept', { required: true })).toMatchObject({
      name: 'termsAccepted',
      input: 'checkbox',
      required: true,
      options: [{ value: 'on', label: 'I accept' }],
      values: [],
    });
    expect(checkboxField('logout-sessions', 'Sign out', { checked: true }).values).toEqual(['on']);
    const kcContext = getKcContextMock({ pageId: 'login-update-password.ftl' });
    expect(logoutOtherSessions(kcContext)).toBe(true);
    expect(logoutOtherSessions({ ...kcContext, logoutOtherSessions: true } as never)).toBe('checked');
    expect(cancelAction(kcContext, keys)).toEqual([]);
    expect(cancelAction({ ...kcContext, isAppInitiatedAction: true }, keys)).toEqual([{ label: 'doCancel', name: 'cancel-aia', value: 'true', variant: 'secondary' }]);
  });
});
