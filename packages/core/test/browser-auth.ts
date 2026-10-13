import { ApiError, createProductClient, unwrap } from '../src/client.js';
import { buildAuthorizeUrl, createPkce, discoverOidc, exchangeCode } from '../src/oidc.js';
import { createWebSession } from '../src/session.js';

interface Paths {
  '/api/items': {
    get: { responses: { 200: { content: { 'application/json': { cookie: boolean } } } } };
    post: { responses: { 200: { content: { 'application/json': { cookie: boolean } } } } };
  };
}

async function main() {
  const results = { cookie: false, csrf: false, denied: false, rawError: false, safeMessage: false, oidc: false, noTokenUrl: false, ok: false };
  const login = await fetch('/login', { method: 'POST' });
  const { csrf } = (await login.json()) as { csrf: string };
  const session = createWebSession({ csrf: () => csrf });
  await session.authenticate();
  const api = createProductClient<Paths>({ baseUrl: location.origin, session });
  const read = await api.GET('/api/items');
  results.cookie = read.response.status === 200 && (read.data as { cookie?: boolean })?.cookie === true;
  const write = await api.POST('/api/items');
  results.csrf = write.response.status === 200;
  const rejected = createWebSession({ csrf: () => 'public-wrong-csrf' });
  await rejected.authenticate();
  const refusal = await createProductClient<Paths>({ baseUrl: location.origin, session: rejected }).POST('/api/items');
  results.denied = refusal.response.status === 403 && rejected.getSnapshot().state === 'denied';
  try {
    unwrap(refusal);
  } catch (error) {
    results.rawError = error instanceof ApiError && JSON.stringify(error.body) === JSON.stringify(rejected.getSnapshot().failure?.body);
    results.safeMessage = error instanceof ApiError && !error.message.includes('public-cookie-credential');
  }
  const options = { allowLoopbackHttp: true };
  const provider = await discoverOidc(location.origin, options);
  const pkce = await createPkce();
  const redirectUri = `${location.origin}/callback`;
  const authorizationUrl = buildAuthorizeUrl(provider, { ...options, clientId: 'public-client', redirectUri, pkce, scopes: ['openid', 'profile'] });
  const callback = new Promise<string>((resolve) => {
    const listener = (event: MessageEvent) => {
      if (event.origin !== location.origin || typeof event.data?.callbackUrl !== 'string') return;
      window.removeEventListener('message', listener);
      resolve(event.data.callbackUrl);
    };
    window.addEventListener('message', listener);
  });
  const popup = window.open(authorizationUrl, 'public-oidc-proof');
  if (!popup) throw new Error('proof popup unavailable');
  const callbackUrl = await callback;
  popup.close();
  const tokens = await exchangeCode(provider, { ...options, clientId: 'public-client', redirectUri, callbackUrl, pkce });
  results.oidc = tokens.accessToken === 'public-op-access' && tokens.displayClaims?.name === 'Public display fixture';
  results.noTokenUrl = [authorizationUrl, callbackUrl].every(
    (url) => !url.includes(tokens.accessToken) && !url.includes(tokens.refreshToken ?? '') && !url.includes(pkce.verifier),
  );
  results.ok = Object.entries(results).every(([key, value]) => key === 'ok' || value);
  const output = document.getElementById('out');
  if (output) output.textContent = JSON.stringify(results);
  (window as unknown as { authReport: typeof results }).authReport = results;
}
void main();
