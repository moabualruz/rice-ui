import { createExpoTokenStore, createSession, type Session } from '@moabualruz/rice-ui-core';
import * as AuthSession from 'expo-auth-session';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { jwtDecode } from 'jwt-decode';

WebBrowser.maybeCompleteAuthSession();

export const product = Constants.expoConfig?.extra?.product as {
  clientId: string;
  issuer: string;
  serverUrl: string;
  scheme: string;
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

export async function signIn(): Promise<boolean> {
  if (signingIn) return false;
  signingIn = true;
  try {
    await sessionReady;
    await signOut();
    const discovery = await AuthSession.fetchDiscoveryAsync(product.issuer);
    if (discovery.discoveryDocument?.issuer !== product.issuer) throw new Error('auth-issuer');
    httpsEndpoint(discovery.authorizationEndpoint);
    httpsEndpoint(discovery.tokenEndpoint);
    const redirectUri = AuthSession.makeRedirectUri({ scheme: product.scheme, path: 'callback' });
    const nonce = Crypto.randomUUID();
    const request = new AuthSession.AuthRequest({
      clientId: product.clientId,
      responseType: AuthSession.ResponseType.Code,
      redirectUri,
      scopes: ['openid', 'profile'],
      usePKCE: true,
      codeChallengeMethod: AuthSession.CodeChallengeMethod.S256,
      extraParams: { nonce },
    });
    await request.makeAuthUrlAsync(discovery);
    const response = await request.promptAsync(discovery);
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
    await session.authenticate(token.accessToken);
    const lifetime = Math.min(token.expiresIn, claims.exp - now, 86400);
    expiryTimer = setTimeout(() => {
      void session.invalidate('expired').catch(() => undefined);
    }, lifetime * 1000);
    return true;
  } catch {
    await signOut();
    throw new Error('auth-sign-in');
  } finally {
    signingIn = false;
  }
}
