import { createSession, createTauriTokenStore } from '@moabualruz/rice-ui-core';
import { type KeycloakIntent, keycloakRequest, withAuthorizationEndpoint } from '@moabualruz/rice-ui-core/auth';
import { buildAuthorizeUrl, createPkce, discoverOidc, exchangeCode } from '@moabualruz/rice-ui-core/oidc';
import { invoke } from '@tauri-apps/api/core';
import product from '../product.config.json';
import { boundedFetch, type Connection, requireConnection } from './product';

export type { KeycloakIntent };

export const session = createSession({ store: createTauriTokenStore(invoke, 'product.session') });
let active = false;

/** connection returns the configured connection, or null while server access or OIDC is disabled. */
export function connection(): Connection | null {
  try {
    return requireConnection(product);
  } catch {
    return null;
  }
}

/** trustedAccountUrl accepts the realm's account-service URL only on the issuer origin, so the token never leaves it. */
export function trustedAccountUrl(value: string | undefined, current: Connection): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.hash && url.origin === new URL(current.issuer).origin ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/**
 * signIn runs one Keycloak intent as an authorization code request with S256 PKCE in the system browser: sign-in,
 * registration (`prompt=create`), password reset (the forgot-credentials endpoint on the configured authorization
 * origin), a provider (`kc_idp_hint`) or an application initiated action (`kc_action`). `locale` is sent as
 * `ui_locales`.
 */
export async function signIn(intent: KeycloakIntent = { kind: 'sign-in' }, locale?: string): Promise<void> {
  if (active) throw new Error('product-login-busy');
  const current = requireConnection(product);
  active = true;
  const epoch = session.getSnapshot().epoch;
  try {
    const options = { fetch: boundedFetch(current) };
    const provider = await discoverOidc(current.issuer, options);
    if (provider.authorization_endpoint !== current.authorizationEndpoint || provider.token_endpoint !== current.tokenEndpoint) {
      throw new Error('product-configuration');
    }
    const { authorizationEndpoint, extraParams } = keycloakRequest(provider, intent, locale ? { locale } : {});
    const endpoint = new URL(authorizationEndpoint);
    if (endpoint.protocol !== 'https:' || endpoint.origin !== new URL(current.authorizationEndpoint).origin) throw new Error('product-configuration');
    const pkce = await createPkce();
    const authorizationUrl = buildAuthorizeUrl(withAuthorizationEndpoint(provider, endpoint.href), {
      clientId: current.clientId,
      redirectUri: 'http://127.0.0.1:0/callback',
      pkce,
      extraParams,
    });
    const callback = await invoke<{ callbackUrl: string; redirectUri: string }>('oidc_loopback_authorize', {
      authorizationUrl,
      state: pkce.state,
      allowLoopbackHttp: false,
    });
    const tokens = await exchangeCode(provider, { ...options, ...callback, clientId: current.clientId, pkce });
    if (session.getSnapshot().epoch !== epoch) throw new Error('auth-cancelled');
    await session.authenticate(tokens.accessToken);
  } finally {
    active = false;
  }
}

export async function signOut(): Promise<void> {
  await session.invalidate('anonymous');
}
