import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import {
  AuthRealmError,
  combineRealmSettings,
  loadRealmSettings,
  localeLabel,
  parsePasswordPolicy,
  parsePublicLoginSettings,
  projectPublicLoginSettings,
  realmOfIssuer,
  useRealmSettings,
} from './authRealm.js';
import type { OidcProvider } from './oidc.js';

const issuer = 'https://id.example.test/realms/demo';
const discovery = (prompts: string[] = ['none', 'login', 'consent', 'create']) => ({
  issuer,
  authorization_endpoint: `${issuer}/protocol/openid-connect/auth`,
  token_endpoint: `${issuer}/protocol/openid-connect/token`,
  prompt_values_supported: prompts,
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function server(routes: Record<string, () => Response>) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const route = routes[url];
    if (!route) return new Response('not found', { status: 404 });
    return route();
  });
}

describe('parsePasswordPolicy', () => {
  test('reads the hint rules and drops the rest', () => {
    expect(parsePasswordPolicy('length(12) and digits(1) and notUsername(undefined) and hashIterations(27500) and maxLength(64) and notEmail(undefined)')).toEqual({
      length: 12,
      digits: 1,
      notUsername: true,
      maxLength: 64,
      notEmail: true,
    });
    expect(parsePasswordPolicy('upperCase(2) and lowerCase(1) and specialChars(1) and passwordHistory(3) and regexPattern(^a)')).toEqual({
      upperCase: 2,
      lowerCase: 1,
      specialChars: 1,
      passwordHistory: 3,
    });
    expect(parsePasswordPolicy(undefined)).toEqual({});
    expect(parsePasswordPolicy('length(x) and garbage')).toEqual({});
  });
});

describe('parsePublicLoginSettings', () => {
  test('keeps the allow-listed keys with the right types and bounds', () => {
    const parsed = parsePublicLoginSettings({
      registrationAllowed: true,
      resetPasswordAllowed: 'yes',
      rememberMe: false,
      displayName: 'x'.repeat(500),
      secret: 'dropped',
      locales: { supported: ['en', 'ar', 'not a tag', 3], defaultTag: 'ar' },
      identityProviders: [{ alias: 'github', displayName: 'GitHub', providerId: 'github' }, { alias: 'bad alias' }, null, { alias: 'oidc' }],
      passwordPolicy: { length: 10, digits: -1, notEmail: true, bogus: 1 },
    });
    expect(parsed).toEqual({
      registrationAllowed: true,
      rememberMe: false,
      displayName: 'x'.repeat(200),
      locales: { supported: ['en', 'ar'], defaultTag: 'ar' },
      identityProviders: [
        { alias: 'github', displayName: 'GitHub', providerId: 'github' },
        { alias: 'oidc', displayName: 'oidc' },
      ],
      passwordPolicy: { length: 10, notEmail: true },
    });
    expect(parsePublicLoginSettings({ locales: { supported: ['en'], defaultTag: 'de' } })).toEqual({ locales: { supported: ['en'] } });
  });

  test('refuses what is not an object', () => {
    for (const value of [null, 'x', [], 3]) expect(() => parsePublicLoginSettings(value)).toThrow(AuthRealmError);
  });
});

test('projectPublicLoginSettings keeps only enabled, visible providers and locales of an internationalized realm', () => {
  expect(
    projectPublicLoginSettings(
      { displayName: 'Demo', registrationAllowed: true, internationalizationEnabled: true, supportedLocales: ['en', 'de'], defaultLocale: 'en', passwordPolicy: 'length(8)' },
      [
        { alias: 'github', displayName: 'GitHub', enabled: true },
        { alias: 'hidden', hideOnLogin: true },
        { alias: 'hidden-25', config: { hideOnLoginPage: 'true' } },
        { alias: 'off', enabled: false },
      ],
    ),
  ).toEqual({
    displayName: 'Demo',
    registrationAllowed: true,
    resetPasswordAllowed: false,
    rememberMe: false,
    loginWithEmailAllowed: true,
    registrationEmailAsUsername: false,
    locales: { supported: ['en', 'de'], defaultTag: 'en' },
    identityProviders: [{ alias: 'github', displayName: 'GitHub' }],
    passwordPolicy: { length: 8 },
  });
  expect(projectPublicLoginSettings({ loginWithEmailAllowed: false }).locales).toBeUndefined();
});

test('realmOfIssuer reads the realm and refuses anything else', () => {
  expect(realmOfIssuer(issuer)).toBe('demo');
  expect(realmOfIssuer('https://id.example.test/auth/realms/my%20realm/')).toBe('my realm');
  expect(() => realmOfIssuer('not a url')).toThrow('auth-realm-issuer');
  expect(() => realmOfIssuer('https://id.example.test/oauth')).toThrow('auth-realm-issuer');
});

test('localeLabel names a language in itself and falls back to the tag', () => {
  expect(localeLabel('de')).toBe('Deutsch');
  expect(localeLabel('!!')).toBe('!!');
});

describe('combineRealmSettings', () => {
  const provider = discovery() as unknown as OidcProvider;
  test('registration comes from the discovery prompt values', () => {
    expect(combineRealmSettings(provider, { realm: 'demo', 'account-service': `${issuer}/account` })).toMatchObject({
      realm: 'demo',
      accountUrl: `${issuer}/account`,
      registrationAllowed: true,
      sources: { registrationAllowed: 'discovery' },
    });
    const closed = combineRealmSettings({ ...provider, prompt_values_supported: ['none'] } as unknown as OidcProvider, {});
    expect(closed.registrationAllowed).toBe(false);
    const silent = combineRealmSettings({ ...provider, prompt_values_supported: undefined } as unknown as OidcProvider, null);
    expect(silent.registrationAllowed).toBeUndefined();
    expect(silent.resetPasswordAllowed).toBeUndefined();
  });

  test('the product projection fills and overrides', () => {
    const settings = combineRealmSettings(
      provider,
      { realm: 'demo' },
      {
        registrationAllowed: false,
        resetPasswordAllowed: true,
        displayName: 'Demo',
        locales: { supported: ['en', 'ar'], defaultTag: 'en' },
        identityProviders: [{ alias: 'github', displayName: 'GitHub' }],
        passwordPolicy: { length: 12 },
      },
    );
    expect(settings).toMatchObject({
      registrationAllowed: false,
      resetPasswordAllowed: true,
      displayName: 'Demo',
      locales: { supported: [{ tag: 'en', label: 'English' }, { tag: 'ar' }], defaultTag: 'en' },
      identityProviders: [{ alias: 'github' }],
      passwordPolicy: { length: 12 },
      sources: {
        registrationAllowed: 'product',
        resetPasswordAllowed: 'product',
        displayName: 'product',
        locales: 'product',
        identityProviders: 'product',
        passwordPolicy: 'product',
      },
    });
    expect(combineRealmSettings(provider, {}, { locales: { supported: ['en'] } }).locales).toEqual({ supported: [{ tag: 'en', label: 'English' }] });
  });

  test('a realm info for another realm is refused', () => {
    expect(() => combineRealmSettings(provider, { realm: 'other' })).toThrow('auth-realm-info');
  });
});

describe('loadRealmSettings', () => {
  test('reads discovery, realm info and the product settings URL', async () => {
    const fetch = server({
      [`${issuer}/.well-known/openid-configuration`]: () => json(discovery(['none', 'login'])),
      [issuer]: () => json({ realm: 'demo', 'account-service': `${issuer}/account` }),
      'https://app.example.test/login-settings': () => json({ resetPasswordAllowed: true, identityProviders: [{ alias: 'google', displayName: 'Google' }] }),
    });
    const settings = await loadRealmSettings({ issuer, fetch, loginSettings: 'https://app.example.test/login-settings' });
    expect(settings).toMatchObject({ realm: 'demo', registrationAllowed: false, resetPasswordAllowed: true, identityProviders: [{ alias: 'google' }] });
  });

  test('takes an object projection and maps failures to codes', async () => {
    const ok = server({ [`${issuer}/.well-known/openid-configuration`]: () => json(discovery()), [issuer]: () => json({ realm: 'demo' }) });
    expect((await loadRealmSettings({ issuer, fetch: ok, loginSettings: { rememberMe: true } })).rememberMe).toBe(true);
    const noInfo = server({ [`${issuer}/.well-known/openid-configuration`]: () => json(discovery()) });
    await expect(loadRealmSettings({ issuer, fetch: noInfo })).rejects.toThrow('auth-realm-info');
    const badSettings = server({
      [`${issuer}/.well-known/openid-configuration`]: () => json(discovery()),
      [issuer]: () => json({ realm: 'demo' }),
      'https://app.example.test/s': () => json([]),
    });
    await expect(loadRealmSettings({ issuer, fetch: badSettings, loginSettings: 'https://app.example.test/s' })).rejects.toThrow('auth-realm-settings');
    await expect(loadRealmSettings({ issuer: 'https://id.example.test/x', fetch: ok })).rejects.toThrow('auth-realm-issuer');
  });
});

describe('useRealmSettings', () => {
  test('loads, reports an error code, and stays idle without options', async () => {
    const fetch = server({ [`${issuer}/.well-known/openid-configuration`]: () => json(discovery()), [issuer]: () => json({ realm: 'demo' }) });
    const { result } = renderHook(() => useRealmSettings({ issuer, fetch }));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.settings?.realm).toBe('demo'));
    const failing = server({});
    const failed = renderHook(() => useRealmSettings({ issuer, fetch: failing }));
    await waitFor(() => expect(failed.result.current.error).toBe('oidc-discovery'));
    const idle = renderHook(() => useRealmSettings(null));
    expect(idle.result.current).toEqual({ settings: null, error: null, loading: false });
  });
});

test.each(['loading', 'ready', 'error'])('clearing options while %s returns to idle', async (phase) => {
  const fetch = server(phase === 'error' ? {} : { [`${issuer}/.well-known/openid-configuration`]: () => json(discovery()), [issuer]: () => json({ realm: 'demo' }) });
  const { result, rerender } = renderHook((enabled: boolean) => useRealmSettings(enabled ? { issuer, fetch } : null), { initialProps: true });
  if (phase === 'ready') await waitFor(() => expect(result.current.settings?.realm).toBe('demo'));
  if (phase === 'error') await waitFor(() => expect(result.current.error).toBe('oidc-discovery'));
  rerender(false);
  expect(result.current).toEqual({ settings: null, error: null, loading: false });
});
