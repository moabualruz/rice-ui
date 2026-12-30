import { describe, expect, test } from 'vitest';
import { AUTH_FLOWS, keycloakRequest, keycloakText, signInEntryView, withAuthorizationEndpoint } from './authFlows.js';
import type { AuthRealmSettings } from './authRealm.js';
import { buildAuthorizeUrl, type OidcProvider } from './oidc.js';

const issuer = 'https://id.example.test/realms/demo';
const provider = { issuer, authorization_endpoint: `${issuer}/protocol/openid-connect/auth`, token_endpoint: `${issuer}/protocol/openid-connect/token` } as OidcProvider;
const pkce = { verifier: 'v'.repeat(43), challenge: 'c'.repeat(43), state: 's', nonce: 'n' };

test('the flow table names every flow once, with a reason', () => {
  const ids = AUTH_FLOWS.map((flow) => flow.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const flow of AUTH_FLOWS) expect(flow.reason.length).toBeGreaterThan(10);
  expect(AUTH_FLOWS.find((flow) => flow.id === 'password-sign-in')?.mode).toBe('redirect');
  expect(AUTH_FLOWS.find((flow) => flow.id === 'register')?.how).toContain('prompt=create (Keycloak 26.1 and later; earlier versions the registrations endpoint)');
  expect(AUTH_FLOWS.filter((flow) => flow.mode === 'embedded').map((flow) => flow.id)).toEqual(['sign-in-entry', 'locale', 'profile', 'linked-accounts', 'sign-out']);
});

describe('keycloakRequest', () => {
  test('maps each intent to the endpoint and parameters Keycloak reads', () => {
    expect(keycloakRequest(provider, { kind: 'sign-in', loginHint: ' alice ' }, { locale: 'ar' })).toEqual({
      authorizationEndpoint: provider.authorization_endpoint,
      extraParams: { login_hint: 'alice', ui_locales: 'ar' },
    });
    const creating = { ...provider, prompt_values_supported: ['none', 'login', 'create'] } as OidcProvider;
    expect(keycloakRequest(creating, { kind: 'register' })).toEqual({ authorizationEndpoint: provider.authorization_endpoint, extraParams: { prompt: 'create' } });
    expect(keycloakRequest(provider, { kind: 'register' })).toEqual({ authorizationEndpoint: `${issuer}/protocol/openid-connect/registrations`, extraParams: {} });
    expect(keycloakRequest(provider, { kind: 'reset-password' }).authorizationEndpoint).toBe(`${issuer}/protocol/openid-connect/forgot-credentials`);
    expect(keycloakRequest(provider, { kind: 'identity-provider', alias: 'github' }).extraParams).toEqual({ kc_idp_hint: 'github' });
    expect(keycloakRequest(provider, { kind: 'action', action: 'UPDATE_PASSWORD' }).extraParams).toEqual({ kc_action: 'UPDATE_PASSWORD' });
    expect(keycloakRequest(provider, { kind: 'sign-in', loginHint: '  ' }).extraParams).toEqual({});
    expect(keycloakRequest(provider, { kind: 'sign-in', loginHint: `${'a'.repeat(254)}😀` }).extraParams).toEqual({ login_hint: 'a'.repeat(254) });
  });

  test('refuses what would change the request', () => {
    expect(() => keycloakRequest(provider, { kind: 'identity-provider', alias: 'a&b' })).toThrow('oidc-url');
    expect(() => keycloakRequest(provider, { kind: 'action', action: 'x y' })).toThrow('oidc-url');
    expect(() => keycloakRequest({ ...provider, authorization_endpoint: 'https://id.example.test/authorize' }, { kind: 'reset-password' })).toThrow('oidc-url');
    expect(() => keycloakRequest({ ...provider, authorization_endpoint: undefined } as unknown as OidcProvider, { kind: 'sign-in' })).toThrow('oidc-url');
  });

  test('feeds buildAuthorizeUrl, which keeps its own protocol parameters', () => {
    const request = keycloakRequest(provider, { kind: 'reset-password', loginHint: 'alice' });
    const url = new URL(
      buildAuthorizeUrl(withAuthorizationEndpoint(provider, request.authorizationEndpoint), {
        clientId: 'app',
        redirectUri: 'https://app.test/cb',
        pkce,
        extraParams: request.extraParams,
      }),
    );
    expect(url.pathname).toBe('/realms/demo/protocol/openid-connect/forgot-credentials');
    expect(url.searchParams.get('login_hint')).toBe('alice');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(() => buildAuthorizeUrl(provider, { clientId: 'app', redirectUri: 'https://app.test/cb', pkce, extraParams: { state: 'x' } })).toThrow('oidc-url');
  });
});

test('signInEntryView shows only what the settings state', () => {
  const base = { realm: 'demo', issuer, provider, sources: {} } as AuthRealmSettings;
  expect(signInEntryView(base)).toEqual({ title: 'demo', identifier: 'none', register: false, resetPassword: false, identityProviders: [], locales: [] });
  const full = signInEntryView(
    {
      ...base,
      displayName: 'Demo',
      registrationAllowed: true,
      resetPasswordAllowed: true,
      identityProviders: [{ alias: 'github', displayName: 'GitHub' }],
      locales: {
        supported: [
          { tag: 'en', label: 'English' },
          { tag: 'ar', label: 'العربية' },
        ],
      },
    },
    { askIdentifier: true },
  );
  expect(full).toMatchObject({ title: 'Demo', identifier: 'usernameOrEmail', register: true, resetPassword: true, locales: [{ tag: 'en' }, { tag: 'ar' }] });
  expect(signInEntryView({ ...base, registrationEmailAsUsername: true }, { askIdentifier: true }).identifier).toBe('email');
  expect(signInEntryView({ ...base, loginWithEmailAllowed: false }, { askIdentifier: true }).identifier).toBe('username');
  expect(signInEntryView({ ...base, locales: { supported: [{ tag: 'en', label: 'English' }] } }).locales).toEqual([]);
});

test('keycloakText renders realm HTML as plain text', () => {
  expect(keycloakText(undefined)).toBe('');
  expect(keycloakText('<p>Read the <a href="javascript:alert(1)">terms</a> &amp; agree.</p><p>Second&nbsp;line</p>')).toBe('Read the terms & agree.\nSecond line');
  expect(keycloakText('A<br/>B &#x41; &#66; &bogus; &#0;')).toBe('A\nB A B &bogus; &#0;');
  expect(keycloakText('<div>x</div><div></div><div></div><div>y</div>')).toBe('x\n\ny');
  expect(keycloakText('Hidden‮reversed')).toBe('Hidden<U+202E>reversed');
  expect(keycloakText('Git<b>Hub</b> <span class="x">SSO</span>&laquo;')).toBe('GitHub SSO\u00ab');
  expect(keycloakText('<img src=x onerror=alert(1)>Logo')).toBe('Logo');
});
