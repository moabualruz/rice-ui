import type { AuthRealmSettings } from './authRealm.js';
import { OidcError, type OidcProvider } from './oidc.js';
import { clip, neutralize } from './viewerText.js';

// Which authentication flows an app screen runs itself and which it hands to the hosted Keycloak theme (docs/auth.md).
// The line: an app never collects a credential. Sign-in is the authorization code flow with PKCE, so every step that
// takes a password, a one-time code, a passkey or a broker login runs on Keycloak's own pages (rendered by the rice-ui
// login theme). The app embeds what needs no credential: the entry screen, launching a flow, and the profile screens
// that run on the Account REST API with the token the app already holds.

export type AuthFlowId =
  | 'sign-in-entry'
  | 'password-sign-in'
  | 'register'
  | 'reset-password'
  | 'identity-provider'
  | 'locale'
  | 'otp'
  | 'webauthn'
  | 'recovery-codes'
  | 'required-actions'
  | 'update-password'
  | 'update-email'
  | 'verify-email'
  | 'terms'
  | 'idp-link'
  | 'select-authenticator'
  | 'profile'
  | 'linked-accounts'
  | 'sign-out';

export type AuthFlowMode = 'embedded' | 'redirect';

export type AuthFlow = { id: AuthFlowId; mode: AuthFlowMode; how: string; reason: string };

/** The embedded versus redirect table; docs/auth.md renders the same rows. */
export const AUTH_FLOWS: readonly AuthFlow[] = [
  {
    id: 'sign-in-entry',
    mode: 'embedded',
    how: 'In-app screen from the realm settings: sign-in, register, reset and provider buttons, locale.',
    reason: 'Collects no credential; every button starts an authorization request.',
  },
  {
    id: 'password-sign-in',
    mode: 'redirect',
    how: 'Authorization code with PKCE; an optional identifier is sent as login_hint.',
    reason: 'An app that takes the password needs the direct grant, which OAuth 2.1 removes and which bypasses MFA, brute force detection and required actions.',
  },
  {
    id: 'register',
    mode: 'redirect',
    how: 'Authorization request with prompt=create (Keycloak 26.1 and later; earlier versions the registrations endpoint).',
    reason: 'Registration runs the realm flow: user profile validation, terms, captcha, email verification.',
  },
  {
    id: 'reset-password',
    mode: 'redirect',
    how: 'The forgot-credentials endpoint with the same authorization parameters.',
    reason: 'The reset is an email link flow owned by Keycloak.',
  },
  {
    id: 'identity-provider',
    mode: 'redirect',
    how: 'Authorization request with kc_idp_hint=<alias>.',
    reason: 'Brokered login runs in the external provider; first-broker-login may ask for review or linking.',
  },
  { id: 'locale', mode: 'embedded', how: 'ui_locales on every authorization request; the hosted theme switches with kc_locale.', reason: 'A preference, not a credential.' },
  { id: 'otp', mode: 'redirect', how: 'Hosted theme: login-otp, login-config-totp, login-reset-otp.', reason: 'One-time codes and their secret are credentials.' },
  {
    id: 'webauthn',
    mode: 'redirect',
    how: 'Hosted theme: webauthn-authenticate, webauthn-register, passkeys.',
    reason: 'A passkey is bound to the Keycloak origin (the relying party), so an app origin cannot use it.',
  },
  { id: 'recovery-codes', mode: 'redirect', how: 'Hosted theme: recovery code setup and input.', reason: 'Recovery codes are credentials.' },
  {
    id: 'required-actions',
    mode: 'redirect',
    how: 'Keycloak runs them inside the authorization request; an app starts one with kc_action.',
    reason: 'They hold the session until they finish.',
  },
  { id: 'update-password', mode: 'redirect', how: 'kc_action=UPDATE_PASSWORD.', reason: 'The Account REST API has no password change; it is a credential.' },
  {
    id: 'update-email',
    mode: 'redirect',
    how: 'kc_action=UPDATE_EMAIL when the realm verifies email changes, otherwise the embedded profile.',
    reason: 'A verified change sends a link Keycloak owns.',
  },
  { id: 'verify-email', mode: 'redirect', how: 'Hosted theme: login-verify-email.', reason: 'An email link flow.' },
  { id: 'terms', mode: 'redirect', how: 'Hosted theme: terms (required action).', reason: 'Acceptance is recorded by Keycloak during the flow.' },
  {
    id: 'idp-link',
    mode: 'redirect',
    how: 'Hosted theme: idp link confirm and email pages; app starts linking with kc_action=idp_link:<alias>.',
    reason: 'Linking proves control of both accounts in a broker flow.',
  },
  { id: 'select-authenticator', mode: 'redirect', how: 'Hosted theme: select-authenticator.', reason: 'A step of the authentication flow.' },
  {
    id: 'profile',
    mode: 'embedded',
    how: 'Account REST API (GET and POST /account with userProfileMetadata) with the access token.',
    reason: 'Authenticated with the token the app holds; validated by the same declarative user profile.',
  },
  { id: 'linked-accounts', mode: 'embedded', how: 'Account REST API GET /account/linked-accounts; linking itself redirects.', reason: 'Listing needs only the token.' },
  {
    id: 'sign-out',
    mode: 'embedded',
    how: 'Clear the local session; end the Keycloak session at end_session_endpoint with id_token_hint when the product keeps one.',
    reason: 'No credential is entered.',
  },
];

export type KeycloakIntent =
  | { kind: 'sign-in'; loginHint?: string }
  | { kind: 'register'; loginHint?: string }
  | { kind: 'reset-password'; loginHint?: string }
  | { kind: 'identity-provider'; alias: string }
  | { kind: 'action'; action: string };

const ACTION = /^[A-Za-z0-9_:.-]{1,100}$/;
const ALIAS = /^[A-Za-z0-9._-]{1,100}$/;

/**
 * keycloakRequest returns the authorization endpoint and the extra parameters of one intent: prompt=create (Keycloak 26.1
 * and later; earlier versions the registrations endpoint) for registration, the forgot-credentials endpoint for a
 * reset, kc_idp_hint for a provider, kc_action for an application initiated action, and ui_locales and login_hint where
 * given. Pass both to `buildAuthorizeUrl` (core `/oidc`) or to expo-auth-session (`extraParams`, and
 * `authorizationEndpoint` on the discovery object).
 */
export function keycloakRequest(
  provider: OidcProvider,
  intent: KeycloakIntent,
  options: { locale?: string } = {},
): { authorizationEndpoint: string; extraParams: Record<string, string> } {
  const authorization = provider.authorization_endpoint;
  if (!authorization) throw new OidcError('oidc-url');
  const extraParams: Record<string, string> = {};
  let authorizationEndpoint = authorization;
  switch (intent.kind) {
    case 'register': {
      // prompt=create is Keycloak 26.1 and later, which lists it in prompt_values_supported when registration is on.
      // Earlier versions open registration at the sibling registrations endpoint instead.
      const prompts = (provider as { prompt_values_supported?: unknown }).prompt_values_supported;
      if (Array.isArray(prompts) && prompts.includes('create')) extraParams.prompt = 'create';
      else authorizationEndpoint = sibling(authorization, 'registrations');
      break;
    }
    case 'reset-password':
      authorizationEndpoint = sibling(authorization, 'forgot-credentials');
      break;
    case 'identity-provider':
      if (!ALIAS.test(intent.alias)) throw new OidcError('oidc-url');
      extraParams.kc_idp_hint = intent.alias;
      break;
    case 'action':
      if (!ACTION.test(intent.action)) throw new OidcError('oidc-url');
      extraParams.kc_action = intent.action;
      break;
  }
  if ('loginHint' in intent && intent.loginHint?.trim()) extraParams.login_hint = clip(intent.loginHint.trim(), 255).text;
  if (options.locale) extraParams.ui_locales = options.locale;
  return { authorizationEndpoint, extraParams };
}

/** sibling returns the Keycloak endpoint next to the authorization endpoint (forgot-credentials, registrations). */
function sibling(authorization: string, name: 'forgot-credentials' | 'registrations'): string {
  const url = new URL(authorization);
  if (!url.pathname.endsWith('/protocol/openid-connect/auth')) throw new OidcError('oidc-url');
  url.pathname = url.pathname.replace(/\/auth$/, `/${name}`);
  return url.href;
}

/** withAuthorizationEndpoint returns the provider with the endpoint of one intent, for buildAuthorizeUrl. */
export function withAuthorizationEndpoint(provider: OidcProvider, authorizationEndpoint: string): OidcProvider {
  return { ...provider, authorization_endpoint: authorizationEndpoint };
}

/** What an in-app sign-in entry screen shows for the realm. Each part is shown only when a source stated it. */
export type SignInEntryView = {
  title: string;
  identifier: 'none' | 'username' | 'email' | 'usernameOrEmail';
  register: boolean;
  resetPassword: boolean;
  identityProviders: AuthRealmSettings['identityProviders'] & {};
  locales: (AuthRealmSettings['locales'] & {})['supported'];
};

/**
 * signInEntryView derives the entry screen. `askIdentifier` adds the optional identifier field that becomes the
 * login_hint (its label follows loginWithEmailAllowed and registrationEmailAsUsername).
 */
export function signInEntryView(settings: AuthRealmSettings, options: { askIdentifier?: boolean } = {}): SignInEntryView {
  const identifier = !options.askIdentifier ? 'none' : settings.registrationEmailAsUsername ? 'email' : settings.loginWithEmailAllowed === false ? 'username' : 'usernameOrEmail';
  return {
    title: settings.displayName ?? settings.realm,
    identifier,
    register: settings.registrationAllowed === true,
    resetPassword: settings.resetPasswordAllowed === true,
    identityProviders: settings.identityProviders ?? [],
    locales: settings.locales && settings.locales.supported.length > 1 ? settings.locales.supported : [],
  };
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  laquo: '\u00ab',
  raquo: '\u00bb',
  lsaquo: '\u2039',
  rsaquo: '\u203a',
  hellip: '\u2026',
  copy: '\u00a9',
  reg: '\u00ae',
  trade: '\u2122',
};

/**
 * keycloakText turns a realm message (which may hold HTML: terms, realm display names, info messages) into plain text
 * for a text node: tags become spaces or line breaks, entities are decoded and hidden characters are neutralized.
 * Nothing is ever rendered as markup.
 */
export function keycloakText(value: string | undefined | null): string {
  if (!value) return '';
  const withBreaks = value
    .replace(/<\s*(br|\/p|\/div|\/li|\/h[1-6])\s*\/?>/gi, '\n')
    .replace(/<\/?\s*(a|abbr|b|bdi|bdo|cite|code|em|i|kbd|mark|q|s|small|span|strong|sub|sup|time|u|var)\b[^>]*>/gi, '')
    .replace(/<[^>]*>/g, ' ');
  const decoded = withBreaks.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
    if (entity[0] === '#') {
      const code = entity[1]?.toLowerCase() === 'x' ? Number.parseInt(entity.slice(2), 16) : Number.parseInt(entity.slice(1), 10);
      return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[entity.toLowerCase()] ?? whole;
  });
  const lines = decoded
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line, index, all) => line !== '' || (index > 0 && all[index - 1] !== ''));
  return neutralize(lines.join('\n').trim()).replace(/<U\+000A>/g, '\n');
}
