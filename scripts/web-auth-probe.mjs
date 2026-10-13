import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const bundle = await build({
  entryPoints: [resolve(root, 'packages/core/test/browser-auth.ts')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  write: false,
});
const error = { class: 'denied', code: 'csrf-rejected', message: 'CSRF rejected', correlationId: 'public-browser-proof' };
const cookie = 'public-cookie-credential';
const csrf = 'public-csrf-fixture';
const tokens = ['public-op-access', 'public-op-refresh', cookie, csrf];
const codes = new Map();
const captured = [];
let origin;
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? '/', origin);
    captured.push(url.href);
    response.setHeader('cache-control', 'no-store');
    response.setHeader('content-type', 'application/json');
    if (url.pathname === '/') {
      response.setHeader('content-type', 'text/html');
      response.end('<!doctype html><html lang="en"><title>Auth proof</title><pre id="out">running</pre><script src="/proof.js"></script></html>');
    } else if (url.pathname === '/proof.js') {
      response.setHeader('content-type', 'text/javascript');
      response.end(bundle.outputFiles[0].text);
    } else if (url.pathname === '/login' && request.method === 'POST') {
      response.setHeader('set-cookie', `session=${cookie}; HttpOnly; SameSite=Strict; Path=/`);
      response.end(JSON.stringify({ csrf }));
    } else if (url.pathname === '/api/items') {
      const hasCookie = request.headers.cookie === `session=${cookie}`;
      if (!hasCookie || (request.method === 'POST' && request.headers['x-csrf-token'] !== csrf)) {
        response.writeHead(403).end(JSON.stringify(error));
      } else {
        response.end(JSON.stringify({ cookie: hasCookie }));
      }
    } else if (url.pathname === '/.well-known/openid-configuration') {
      response.end(
        JSON.stringify({
          issuer: origin,
          authorization_endpoint: `${origin}/authorize`,
          token_endpoint: `${origin}/token`,
          response_types_supported: ['code'],
          id_token_signing_alg_values_supported: ['RS256'],
        }),
      );
    } else if (url.pathname === '/authorize') {
      assert.equal(url.searchParams.get('client_id'), 'public-client');
      assert.equal(url.searchParams.get('redirect_uri'), `${origin}/callback`);
      assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
      const code = randomUUID();
      codes.set(code, { challenge: url.searchParams.get('code_challenge'), nonce: url.searchParams.get('nonce') });
      const callback = new URL(`${origin}/callback`);
      callback.searchParams.set('code', code);
      callback.searchParams.set('state', url.searchParams.get('state') ?? '');
      callback.searchParams.set('iss', origin);
      response.writeHead(302, { location: callback.href }).end();
    } else if (url.pathname === '/callback') {
      response.setHeader('content-type', 'text/html');
      response.end('<!doctype html><html lang="en"><title>Public callback</title><script>opener.postMessage({callbackUrl:location.href},location.origin)</script></html>');
    } else if (url.pathname === '/token' && request.method === 'POST') {
      let body = '';
      for await (const chunk of request) {
        body += chunk;
        if (body.length > 8192) throw new Error('invalid proof request');
      }
      const parameters = new URLSearchParams(body);
      const grant = codes.get(parameters.get('code'));
      codes.delete(parameters.get('code'));
      if (
        !grant ||
        createHash('sha256')
          .update(parameters.get('code_verifier') ?? '')
          .digest('base64url') !== grant.challenge
      ) {
        response.writeHead(400).end(JSON.stringify({ error: 'invalid_grant' }));
        return;
      }
      const now = Math.floor(Date.now() / 1000);
      const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
      const claims = { iss: origin, aud: 'public-client', sub: 'public-subject', exp: now + 60, iat: now, nonce: grant.nonce, name: 'Public display fixture' };
      const idToken = `${encode({ alg: 'RS256' })}.${encode(claims)}.${Buffer.from('public-fake-signature').toString('base64url')}`;
      response.end(JSON.stringify({ access_token: tokens[0], refresh_token: tokens[1], token_type: 'Bearer', expires_in: 60, id_token: idToken }));
    } else {
      response.writeHead(404).end('{}');
    }
  } catch {
    if (!response.headersSent) response.writeHead(400);
    response.end('{}');
  }
});
let browser;
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  const consoleMessages = [];
  const pageErrors = [];
  page.on('console', (event) => consoleMessages.push(event.text()));
  page.on('pageerror', (event) => pageErrors.push(event.message));
  await page.goto(origin);
  await page.waitForFunction(() => window.authReport !== undefined, { timeout: 20000 });
  const report = await page.evaluate(() => window.authReport);
  assert.equal(report.ok, true, JSON.stringify(report));
  assert.equal(pageErrors.length, 0, 'browser script error');
  assert.equal(
    tokens.some((token) => captured.some((url) => url.includes(token))),
    false,
    'credential appeared in request URL',
  );
  assert.equal(
    tokens.some((token) => consoleMessages.some((message) => message.includes(token))),
    false,
    'credential appeared in browser console',
  );
  assert.equal(
    (await context.cookies()).some((item) => item.name === 'session' && item.httpOnly),
    true,
  );
  console.log(`web auth report: ${JSON.stringify(report)} browser=${browser.version()} httpOnly=true credentialFreeUrls=true credentialFreeConsole=true`);
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
