// @vitest-environment node
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { buildAuthorizeUrl, createPkce, discoverOidc, exchangeCode, type Pkce } from '../src/oidc';

let origin: string;
let challenge: string;
let nonce: string;
let wrongNonce = false;
let failDiscovery = false;
let failToken = false;
let tokenType = 'Bearer';
let tokenRequests = 0;
const captured: string[] = [];
const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', origin);
  response.setHeader('content-type', 'application/json');
  if (url.pathname === '/.well-known/openid-configuration') {
    response.end(
      JSON.stringify({
        issuer: failDiscovery ? 'https://wrong.test' : origin,
        authorization_endpoint: `${origin}/authorize`,
        token_endpoint: `${origin}/token`,
        response_types_supported: ['code'],
        id_token_signing_alg_values_supported: ['RS256'],
      }),
    );
  } else if (url.pathname === '/authorize') {
    challenge = url.searchParams.get('code_challenge') ?? '';
    nonce = url.searchParams.get('nonce') ?? '';
    const callback = new URL(url.searchParams.get('redirect_uri') ?? '');
    callback.searchParams.set('code', 'public-fixture-code');
    callback.searchParams.set('state', url.searchParams.get('state') ?? '');
    callback.searchParams.set('iss', origin);
    response.writeHead(302, { location: callback.href });
    response.end();
  } else if (url.pathname === '/token') {
    tokenRequests++;
    let body = '';
    for await (const chunk of request) body += chunk;
    const parameters = new URLSearchParams(body);
    if (
      failToken ||
      createHash('sha256')
        .update(parameters.get('code_verifier') ?? '')
        .digest('base64url') !== challenge
    ) {
      response.writeHead(400);
      response.end(JSON.stringify({ error: 'invalid_grant', error_description: 'sensitive provider details' }));
      return;
    }
    const now = Math.floor(Date.now() / 1000);
    const claims = { iss: origin, aud: 'fixture-client', sub: 'fixture-subject', exp: now + 60, iat: now, nonce: wrongNonce ? 'wrong' : nonce, name: 'Display only' };
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const idToken = `${encode({ alg: 'RS256' })}.${encode(claims)}.${Buffer.from('not-a-real-signature').toString('base64url')}`;
    response.end(JSON.stringify({ access_token: 'public-fixture-access', refresh_token: 'public-fixture-refresh', expires_in: 60, token_type: tokenType, id_token: idToken }));
  } else {
    response.writeHead(404);
    response.end('{}');
  }
});

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
const options = { allowLoopbackHttp: true };

async function redirect(pkce: Pkce): Promise<{ callbackUrl: string; redirectUri: string }> {
  const provider = await discoverOidc(origin, options);
  const redirectUri = `${origin}/callback`;
  const authorization = buildAuthorizeUrl(provider, { ...options, clientId: 'fixture-client', redirectUri, pkce, scopes: ['openid', 'profile'] });
  const url = new URL(authorization);
  expect(url.searchParams.get('code_challenge_method')).toBe('S256');
  expect(url.searchParams.get('scope')).toBe('openid profile');
  expect(authorization).not.toContain(pkce.verifier);
  expect(authorization).not.toContain('access_token');
  captured.push(authorization);
  const response = await fetch(authorization, { redirect: 'manual' });
  return { callbackUrl: response.headers.get('location') ?? '', redirectUri };
}

test('the real stub OP discovers, accepts S256 code exchange and returns display-only claims without signature verification', async () => {
  const provider = await discoverOidc(origin, options);
  const pkce = await createPkce();
  expect(pkce.verifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
  expect(pkce.challenge).not.toBe(pkce.verifier);
  expect(pkce.state).not.toBe(pkce.nonce);
  const callback = await redirect(pkce);
  const tokens = await exchangeCode(provider, { ...options, ...callback, pkce, clientId: 'fixture-client' });
  expect(tokens).toMatchObject({
    accessToken: 'public-fixture-access',
    refreshToken: 'public-fixture-refresh',
    expiresIn: 60,
    displayClaims: { name: 'Display only', nonce: pkce.nonce },
  });
  expect(JSON.stringify(captured)).not.toContain(tokens.accessToken);
  expect(JSON.stringify(captured)).not.toContain(tokens.refreshToken);
  await expect(exchangeCode(provider, { ...options, ...callback, pkce, clientId: 'fixture-client' })).rejects.toThrow('oidc-callback');
});

test.each(['state', 'origin', 'path', 'fragment', 'code'])('a mismatched callback %s is rejected before the token request', async (part) => {
  const provider = await discoverOidc(origin, options);
  const pkce = await createPkce();
  const callback = await redirect(pkce);
  const url = new URL(callback.callbackUrl);
  if (part === 'state') url.searchParams.set('state', 'wrong');
  if (part === 'origin') url.hostname = 'localhost';
  if (part === 'path') url.pathname = '/wrong';
  if (part === 'fragment') url.hash = 'access_token=forbidden';
  if (part === 'code') url.searchParams.delete('code');
  const before = tokenRequests;
  await expect(exchangeCode(provider, { ...options, ...callback, callbackUrl: url.href, pkce, clientId: 'fixture-client' })).rejects.toThrow('oidc-callback');
  expect(tokenRequests).toBe(before);
});

test.each(['different-app://callback', 'rice://different-host'])('a native callback with the wrong scheme or authority %s is rejected before exchange', async (redirectBase) => {
  const provider = await discoverOidc(origin, options);
  const pkce = await createPkce();
  await redirect(pkce);
  const callbackUrl = new URL(redirectBase);
  callbackUrl.searchParams.set('state', pkce.state);
  callbackUrl.searchParams.set('code', 'public-fixture-code');
  callbackUrl.searchParams.set('iss', origin);
  const before = tokenRequests;
  await expect(exchangeCode(provider, { ...options, clientId: 'fixture-client', redirectUri: 'rice://callback', callbackUrl: callbackUrl.href, pkce })).rejects.toThrow(
    'oidc-callback',
  );
  expect(tokenRequests).toBe(before);
});

test('nonce mismatches and provider errors yield only stable sanitized errors', async () => {
  const provider = await discoverOidc(origin, options);
  for (const failure of ['nonce', 'token', 'type']) {
    const pkce = await createPkce();
    const callback = await redirect(pkce);
    wrongNonce = failure === 'nonce';
    failToken = failure === 'token';
    tokenType = failure === 'type' ? 'Unknown' : 'Bearer';
    await expect(exchangeCode(provider, { ...options, ...callback, pkce, clientId: 'fixture-client' })).rejects.toThrow('oidc-exchange');
    wrongNonce = false;
    failToken = false;
    tokenType = 'Bearer';
  }
});

test('discovery binds the configured issuer and transport refuses non-loopback plaintext or URL credentials', async () => {
  failDiscovery = true;
  await expect(discoverOidc(origin, options)).rejects.toThrow('oidc-discovery');
  failDiscovery = false;
  for (const url of ['http://example.test', 'https://user:password@example.test', 'https://example.test/#fragment', 'not a URL', '']) {
    await expect(discoverOidc(url, options)).rejects.toThrow('oidc-url');
  }
  await expect(discoverOidc(origin)).rejects.toThrow('oidc-url');
  const provider = await discoverOidc(origin, options);
  expect(
    buildAuthorizeUrl(
      { ...provider, authorization_endpoint: 'https://example.test/authorize' },
      { clientId: 'fixture-client', redirectUri: 'app://callback', pkce: await createPkce() },
    ),
  ).toContain('scope=openid');
});
