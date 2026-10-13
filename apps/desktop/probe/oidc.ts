import { buildAuthorizeUrl, createPkce, discoverOidc, exchangeCode } from '@moabualruz/rice-ui-core/oidc';
import { invoke } from '@tauri-apps/api/core';

async function main() {
  const stub = new URL(new URLSearchParams(location.search).get('stub') ?? 'http://127.0.0.1:18790');
  if (stub.protocol !== 'http:' || stub.hostname !== '127.0.0.1' || stub.username || stub.password || stub.search || stub.hash || stub.pathname !== '/') {
    throw new Error('invalid public proof endpoint');
  }
  const results = {
    discovery: false,
    ipc: false,
    systemBrowser: false,
    actualRedirect: false,
    state: false,
    pkce: false,
    nonce: false,
    exchange: false,
    noTokenUrl: false,
    ok: false,
  };
  try {
    const options = { allowLoopbackHttp: true };
    const provider = await discoverOidc(stub.origin, options);
    results.discovery = provider.issuer === stub.origin;
    const pkce = await createPkce();
    const authorizationUrl = buildAuthorizeUrl(provider, { ...options, clientId: 'public-desktop-client', redirectUri: 'http://127.0.0.1:0/callback', pkce });
    const callback = await invoke<{ callbackUrl: string; redirectUri: string }>('oidc_loopback_authorize', { authorizationUrl, state: pkce.state, allowLoopbackHttp: true });
    results.ipc = true;
    const redirect = new URL(callback.redirectUri);
    const callbackUrl = new URL(callback.callbackUrl);
    results.actualRedirect = redirect.protocol === 'http:' && redirect.hostname === '127.0.0.1' && Number(redirect.port) > 0 && redirect.pathname === '/callback';
    results.state = callbackUrl.searchParams.get('state') === pkce.state && callbackUrl.origin === redirect.origin;
    const tokens = await exchangeCode(provider, { ...options, ...callback, clientId: 'public-desktop-client', pkce });
    results.exchange = tokens.accessToken === 'public-desktop-access' && tokens.refreshToken === 'public-desktop-refresh';
    results.nonce = tokens.displayClaims?.nonce === pkce.nonce;
    const observations = (await (await fetch(new URL('/observations', stub))).json()) as { systemBrowser: boolean; pkce: boolean; redirect: boolean; noTokenUrl: boolean };
    results.systemBrowser = observations.systemBrowser === true;
    results.pkce = observations.pkce === true;
    results.actualRedirect &&= observations.redirect === true;
    results.noTokenUrl =
      observations.noTokenUrl === true &&
      [authorizationUrl, callback.callbackUrl, callback.redirectUri].every(
        (url) => !url.includes(pkce.verifier) && !url.includes(tokens.accessToken) && !url.includes(tokens.refreshToken ?? 'public-desktop-refresh'),
      );
  } catch {
    // The proof reports booleans only, never callback codes, verifier, tokens or native errors.
  }
  results.ok = Object.entries(results).every(([key, value]) => key === 'ok' || value);
  const output = document.getElementById('out');
  if (output) output.textContent = JSON.stringify(results);
  await fetch(new URL('/report', stub), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(results) });
}
void main();
