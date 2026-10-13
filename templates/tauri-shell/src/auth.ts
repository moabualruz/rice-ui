import { createSession, createTauriTokenStore } from '@moabualruz/rice-ui-core';
import { buildAuthorizeUrl, createPkce, discoverOidc, exchangeCode } from '@moabualruz/rice-ui-core/oidc';
import { invoke } from '@tauri-apps/api/core';
import product from '../product.config.json';
import { boundedFetch, requireConnection } from './product';

export const session = createSession({ store: createTauriTokenStore(invoke, 'product.session') });
let active = false;

export async function signIn(): Promise<void> {
  if (active) throw new Error('product-login-busy');
  const connection = requireConnection(product);
  active = true;
  try {
    const options = { fetch: boundedFetch(connection) };
    const provider = await discoverOidc(connection.issuer, options);
    if (provider.authorization_endpoint !== connection.authorizationEndpoint || provider.token_endpoint !== connection.tokenEndpoint) {
      throw new Error('product-configuration');
    }
    const pkce = await createPkce();
    const authorizationUrl = buildAuthorizeUrl(provider, {
      clientId: connection.clientId,
      redirectUri: 'http://127.0.0.1:0/callback',
      pkce,
    });
    const callback = await invoke<{ callbackUrl: string; redirectUri: string }>('oidc_loopback_authorize', {
      authorizationUrl,
      state: pkce.state,
      allowLoopbackHttp: false,
    });
    const tokens = await exchangeCode(provider, { ...options, ...callback, clientId: connection.clientId, pkce });
    await session.authenticate(tokens.accessToken);
  } finally {
    active = false;
  }
}

export async function signOut(): Promise<void> {
  await session.invalidate('anonymous');
}
