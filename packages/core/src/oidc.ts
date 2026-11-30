import * as oauth from 'oauth4webapi';

export type Pkce = { verifier: string; challenge: string; state: string; nonce: string };
export type OidcOptions = { fetch?: typeof globalThis.fetch; allowLoopbackHttp?: boolean };
export type OidcProvider = oauth.AuthorizationServer;
export type OidcTokens = { accessToken: string; refreshToken?: string; expiresIn?: number; displayClaims?: oauth.IDToken };

export class OidcError extends Error {
  constructor(readonly code: 'oidc-url' | 'oidc-discovery' | 'oidc-callback' | 'oidc-exchange') {
    super(code);
    this.name = 'OidcError';
  }
}

function endpoint(value: string | undefined, options: OidcOptions): URL {
  if (!value) throw new OidcError('oidc-url');
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new OidcError('oidc-url');
  }
  const loopback = ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname);
  if (url.username || url.password || url.hash || !(url.protocol === 'https:' || (options.allowLoopbackHttp && loopback && url.protocol === 'http:')))
    throw new OidcError('oidc-url');
  return url;
}

function transport(options: OidcOptions) {
  return { [oauth.allowInsecureRequests]: options.allowLoopbackHttp === true, [oauth.customFetch]: options.fetch };
}

export async function createPkce(): Promise<Pkce> {
  const verifier = oauth.generateRandomCodeVerifier();
  return { verifier, challenge: await oauth.calculatePKCECodeChallenge(verifier), state: oauth.generateRandomState(), nonce: oauth.generateRandomNonce() };
}

export async function discoverOidc(issuer: string, options: OidcOptions = {}): Promise<OidcProvider> {
  const url = endpoint(issuer, options);
  try {
    const provider = await oauth.processDiscoveryResponse(url, await oauth.discoveryRequest(url, transport(options)));
    endpoint(provider.authorization_endpoint, options);
    endpoint(provider.token_endpoint, options);
    return provider;
  } catch {
    throw new OidcError('oidc-discovery');
  }
}

// Parameters the authorization request sets itself; extra parameters may not replace them.
const PROTOCOL_PARAMETERS = new Set(['client_id', 'redirect_uri', 'response_type', 'scope', 'code_challenge', 'code_challenge_method', 'state', 'nonce']);

export function buildAuthorizeUrl(
  provider: OidcProvider,
  options: { clientId: string; redirectUri: string; pkce: Pkce; scopes?: string[]; extraParams?: Record<string, string> } & OidcOptions,
): string {
  const url = endpoint(provider.authorization_endpoint, options);
  for (const [key, value] of Object.entries(options.extraParams ?? {})) {
    if (PROTOCOL_PARAMETERS.has(key)) throw new OidcError('oidc-url');
    url.searchParams.set(key, value);
  }
  const parameters = {
    client_id: options.clientId,
    redirect_uri: options.redirectUri,
    response_type: 'code',
    scope: ['openid', ...(options.scopes ?? [])].filter((scope, index, all) => all.indexOf(scope) === index).join(' '),
    code_challenge: options.pkce.challenge,
    code_challenge_method: 'S256',
    state: options.pkce.state,
    nonce: options.pkce.nonce,
  };
  for (const [key, value] of Object.entries(parameters)) url.searchParams.set(key, value);
  return url.href;
}

const consumed = new WeakSet<Pkce>();

export async function exchangeCode(provider: OidcProvider, options: { clientId: string; redirectUri: string; callbackUrl: string; pkce: Pkce } & OidcOptions): Promise<OidcTokens> {
  endpoint(provider.token_endpoint, options);
  const client: oauth.Client = { client_id: options.clientId, token_endpoint_auth_method: 'none' };
  let parameters: URLSearchParams;
  try {
    const callback = new URL(options.callbackUrl);
    const redirect = new URL(options.redirectUri);
    if (
      consumed.has(options.pkce) ||
      callback.protocol !== redirect.protocol ||
      callback.host !== redirect.host ||
      callback.pathname !== redirect.pathname ||
      callback.username ||
      callback.password ||
      callback.hash
    )
      throw new OidcError('oidc-callback');
    parameters = oauth.validateAuthResponse(provider, client, callback, options.pkce.state);
    if (!parameters.get('code')) throw new OidcError('oidc-callback');
    consumed.add(options.pkce);
  } catch {
    throw new OidcError('oidc-callback');
  }
  try {
    const response = await oauth.authorizationCodeGrantRequest(provider, client, oauth.None(), parameters, options.redirectUri, options.pkce.verifier, transport(options));
    const tokens = await oauth.processAuthorizationCodeResponse(provider, client, response, { expectedNonce: options.pkce.nonce, requireIdToken: true });
    if (tokens.token_type !== 'bearer') throw new OidcError('oidc-exchange');
    return {
      accessToken: tokens.access_token,
      ...(tokens.refresh_token ? { refreshToken: tokens.refresh_token } : {}),
      ...(tokens.expires_in !== undefined ? { expiresIn: tokens.expires_in } : {}),
      displayClaims: oauth.getValidatedIdTokenClaims(tokens),
    };
  } catch {
    throw new OidcError('oidc-exchange');
  }
}
