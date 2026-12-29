import { createExpoTokenStore, createSession, type Session } from '@moabualruz/rice-ui-core';
import { type KeycloakIntent, keycloakRequest } from '@moabualruz/rice-ui-core/auth';
import type { OidcProvider } from '@moabualruz/rice-ui-core/oidc';
import * as AuthSession from 'expo-auth-session';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { jwtDecode } from 'jwt-decode';

WebBrowser.maybeCompleteAuthSession();

export type { KeycloakIntent };

export const product = Constants.expoConfig?.extra?.product as {
  clientId: string;
  issuer: string;
  serverUrl: string;
  scheme: string;
  /** Optional HTTPS URL of the product's public login settings (`projectPublicLoginSettings`). */
  loginSettingsUrl?: string;
};

function httpsEndpoint(value: string | undefined): string {
  if (!value) throw new Error('auth-endpoint');
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.hash) throw new Error('auth-endpoint');
  return value;
}

if (!product?.clientId || !/^[a-z][a-z0-9.-]*$/.test(product.scheme)) throw new Error('product-config');
httpsEndpoint(product.issuer);
httpsEndpoint(product.serverUrl);
if (product.loginSettingsUrl !== undefined) httpsEndpoint(product.loginSettingsUrl);

// The only origins the sign-in screens may call: the issuer (discovery, realm info, Account REST API) and the optional
// login settings endpoint. The product API has its own client.
const authOrigins = [...new Set([new URL(product.issuer).origin, ...(product.loginSettingsUrl ? [new URL(product.loginSettingsUrl).origin] : [])])];

/**
 * authFetch is the bounded transport of the realm settings loader and the Account client: HTTPS to the configured
 * origins only, no credentials or cookies, 15 seconds at most. React Native's fetch follows redirects itself (it has no
 * `redirect: 'error'`), so keep the issuer and the settings endpoint free of cross-origin redirects.
 */
export const authFetch: typeof fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || !authOrigins.includes(url.origin)) throw new Error('auth-request-origin');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  const outer = init?.signal;
  const abort = () => controller.abort();
  if (outer?.aborted) controller.abort();
  else outer?.addEventListener('abort', abort);
  try {
    return await fetch(url.href, { ...init, credentials: 'omit', signal: controller.signal });
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener('abort', abort);
  }
};

/** accountUrl accepts the realm's account-service URL only on the issuer origin, so the token never leaves it. */
export function trustedAccountUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.hash && url.origin === new URL(product.issuer).origin ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export const session: Session = createSession({ store: createExpoTokenStore(SecureStore, `${product.scheme}.session`) });
let expiryTimer: ReturnType<typeof setTimeout> | undefined;
let signingIn = false;

export async function signOut(): Promise<void> {
  clearTimeout(expiryTimer);
  expiryTimer = undefined;
  await session.invalidate('anonymous');
}

// Do not restore an opaque access token without product-owned expiry and revocation checks.
export const sessionReady = signOut();

// Parameters the request sets itself; an intent may not replace them.
const PROTOCOL_PARAMETERS = new Set(['client_id', 'redirect_uri', 'response_type', 'scope', 'code_challenge', 'code_challenge_method', 'state', 'nonce', 'client_secret']);

/**
 * signIn runs one Keycloak intent as an authorization code request with S256 PKCE in the system browser: sign-in,
 * registration (`prompt=create` on Keycloak 26.1 and later, or the `registrations` endpoint before 26.1), password
 * reset (the forgot-credentials endpoint), a provider (`kc_idp_hint`) or an application initiated action (`kc_action`).
 * `locale` is sent as `ui_locales`. Resolves false when the person cancelled. An action keeps the current session
 * until the new one is checked; every other intent starts clean.
 */
export async function signIn(intent: KeycloakIntent = { kind: 'sign-in' }, locale?: string): Promise<boolean> {
  if (signingIn) return false;
  signingIn = true;
  let epoch = session.getSnapshot().epoch;
  const keepSession = intent.kind === 'action';
  try {
    await sessionReady;
    if (session.getSnapshot().epoch !== epoch) return false;
    if (!keepSession) {
      const clearing = signOut();
      epoch = session.getSnapshot().epoch;
      await clearing;
    }
    const discovery = await AuthSession.fetchDiscoveryAsync(product.issuer);
    if (discovery.discoveryDocument?.issuer !== product.issuer) throw new Error('auth-issuer');
    const authorization = new URL(httpsEndpoint(discovery.authorizationEndpoint));
    httpsEndpoint(discovery.tokenEndpoint);
    const prompts = discovery.discoveryDocument?.prompt_values_supported;
    const provider = {
      issuer: product.issuer,
      authorization_endpoint: authorization.href,
      ...(Array.isArray(prompts) ? { prompt_values_supported: prompts } : {}),
    } as OidcProvider;
    const { authorizationEndpoint, extraParams } = keycloakRequest(provider, intent, locale ? { locale } : {});
    if (new URL(httpsEndpoint(authorizationEndpoint)).origin !== authorization.origin) throw new Error('auth-endpoint');
    if (Object.keys(extraParams).some((key) => PROTOCOL_PARAMETERS.has(key))) throw new Error('auth-endpoint');
    const requestDiscovery = { ...discovery, authorizationEndpoint };
    const redirectUri = AuthSession.makeRedirectUri({ scheme: product.scheme, path: 'callback' });
    const nonce = Crypto.randomUUID();
    const request = new AuthSession.AuthRequest({
      clientId: product.clientId,
      responseType: AuthSession.ResponseType.Code,
      redirectUri,
      scopes: ['openid', 'profile'],
      usePKCE: true,
      codeChallengeMethod: AuthSession.CodeChallengeMethod.S256,
      extraParams: { ...extraParams, nonce },
    });
    await request.makeAuthUrlAsync(requestDiscovery);
    const response = await request.promptAsync(requestDiscovery);
    if (response.type === 'cancel' || response.type === 'dismiss') return false;
    if (response.type !== 'success' || !request.codeVerifier || !response.params.code || response.params.state !== request.state) throw new Error('auth-callback');
    const callback = new URL(response.url);
    const expected = new URL(redirectUri);
    if (
      callback.protocol !== expected.protocol ||
      callback.host !== expected.host ||
      callback.pathname !== expected.pathname ||
      callback.hash ||
      callback.searchParams.has('access_token') ||
      callback.searchParams.has('id_token')
    )
      throw new Error('auth-callback');
    const token = await AuthSession.exchangeCodeAsync(
      { clientId: product.clientId, code: response.params.code, redirectUri, extraParams: { code_verifier: request.codeVerifier } },
      discovery,
    );
    if (!token.idToken || !token.accessToken || token.tokenType?.toLowerCase() !== 'bearer') throw new Error('auth-token');
    const claims = jwtDecode<{ nonce?: string; iss?: string; aud?: string | string[]; azp?: string; exp?: number; iat?: number }>(token.idToken);
    const now = Math.floor(Date.now() / 1000);
    const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (
      claims.nonce !== nonce ||
      claims.iss !== product.issuer ||
      !audience.includes(product.clientId) ||
      (audience.length > 1 && claims.azp !== product.clientId) ||
      (claims.azp !== undefined && claims.azp !== product.clientId) ||
      typeof claims.exp !== 'number' ||
      !Number.isFinite(claims.exp) ||
      claims.exp <= now ||
      typeof claims.iat !== 'number' ||
      !Number.isFinite(claims.iat) ||
      claims.iat > now + 60 ||
      typeof token.expiresIn !== 'number' ||
      !Number.isFinite(token.expiresIn) ||
      token.expiresIn <= 0
    )
      throw new Error('auth-claims');
    if (session.getSnapshot().epoch !== epoch) return false;
    clearTimeout(expiryTimer);
    await session.authenticate(token.accessToken);
    if (session.getSnapshot().state !== 'authenticated') return false;
    const lifetime = Math.min(token.expiresIn, claims.exp - now, 86400);
    expiryTimer = setTimeout(() => {
      void session.invalidate('expired').catch(() => undefined);
    }, lifetime * 1000);
    // Keycloak reports a cancelled application initiated action with kc_action_status; the new session still holds.
    return response.params.kc_action_status !== 'cancelled';
  } catch {
    if (session.getSnapshot().epoch !== epoch) return false;
    await signOut();
    throw new Error('auth-sign-in');
  } finally {
    signingIn = false;
  }
}
