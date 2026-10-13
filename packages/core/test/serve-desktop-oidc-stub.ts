import { createHash, randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';

const port = Number(process.env.PORT ?? 18790);
const issuer = `http://127.0.0.1:${port}`;
const origins = new Set(['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost']);
const fields = ['discovery', 'ipc', 'systemBrowser', 'actualRedirect', 'state', 'pkce', 'nonce', 'exchange', 'noTokenUrl', 'ok'];
const codes = new Map<string, { challenge: string; nonce: string; redirect: string; expires: number }>();
const observations = { systemBrowser: false, pkce: false, redirect: false, noTokenUrl: true };

async function body(request: IncomingMessage): Promise<string> {
  let content = '';
  for await (const chunk of request) {
    content += chunk;
    if (Buffer.byteLength(content) > 8192) throw new Error('invalid public fixture');
  }
  return content;
}

const server = createServer({ maxHeaderSize: 8192, requestTimeout: 5000, headersTimeout: 5000 }, async (request, response) => {
  try {
    const url = new URL(request.url ?? '/', issuer);
    const origin = request.headers.origin ?? '';
    if (origin && !origins.has(origin)) {
      response.writeHead(403).end();
      return;
    }
    if (origin) {
      response.setHeader('access-control-allow-origin', origin);
      response.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
      response.setHeader('access-control-allow-headers', 'content-type');
      response.setHeader('vary', 'Origin');
    }
    response.setHeader('cache-control', 'no-store');
    response.setHeader('referrer-policy', 'no-referrer');
    response.setHeader('content-type', 'application/json');
    if ([...url.searchParams.keys()].some((key) => ['access_token', 'refresh_token', 'id_token', 'code_verifier', 'client_secret'].includes(key))) {
      observations.noTokenUrl = false;
      throw new Error('invalid public fixture');
    }
    if (request.method === 'OPTIONS') {
      response.writeHead(204).end();
    } else if (url.pathname === '/health' && request.method === 'GET') {
      response.writeHead(204).end();
    } else if (url.pathname === '/.well-known/openid-configuration' && request.method === 'GET') {
      response.end(
        JSON.stringify({
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          response_types_supported: ['code'],
          id_token_signing_alg_values_supported: ['RS256'],
        }),
      );
    } else if (url.pathname === '/authorize' && request.method === 'GET') {
      const redirect = url.searchParams.get('redirect_uri') ?? '';
      const callback = new URL(redirect);
      const state = url.searchParams.get('state');
      const challenge = url.searchParams.get('code_challenge') ?? '';
      const nonce = url.searchParams.get('nonce') ?? '';
      if (
        callback.protocol !== 'http:' ||
        callback.hostname !== '127.0.0.1' ||
        Number(callback.port) <= 0 ||
        callback.pathname !== '/callback' ||
        callback.search ||
        callback.hash ||
        callback.username ||
        callback.password ||
        url.searchParams.get('client_id') !== 'public-desktop-client' ||
        url.searchParams.get('response_type') !== 'code' ||
        url.searchParams.get('code_challenge_method') !== 'S256' ||
        !/^[A-Za-z0-9_-]{43}$/.test(challenge) ||
        !state ||
        !nonce ||
        codes.size >= 8
      )
        throw new Error('invalid public fixture');
      observations.systemBrowser = !origin && (request.headers.accept ?? '').includes('text/html');
      observations.redirect = true;
      const code = randomUUID();
      codes.set(code, { challenge, nonce, redirect, expires: Date.now() + 120000 });
      callback.searchParams.set('code', code);
      callback.searchParams.set('state', state);
      callback.searchParams.set('iss', issuer);
      response.writeHead(302, { location: callback.href }).end();
    } else if (url.pathname === '/token' && request.method === 'POST' && origins.has(origin)) {
      const parameters = new URLSearchParams(await body(request));
      const code = parameters.get('code') ?? '';
      const grant = codes.get(code);
      codes.delete(code);
      if (
        !grant ||
        grant.expires < Date.now() ||
        parameters.get('client_id') !== 'public-desktop-client' ||
        parameters.get('grant_type') !== 'authorization_code' ||
        parameters.get('redirect_uri') !== grant.redirect ||
        createHash('sha256')
          .update(parameters.get('code_verifier') ?? '')
          .digest('base64url') !== grant.challenge
      ) {
        response.writeHead(400).end(JSON.stringify({ error: 'invalid_grant' }));
        return;
      }
      observations.pkce = true;
      const now = Math.floor(Date.now() / 1000);
      const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
      const claims = { iss: issuer, aud: 'public-desktop-client', sub: 'public-subject', exp: now + 60, iat: now, nonce: grant.nonce };
      const idToken = `${encode({ alg: 'RS256' })}.${encode(claims)}.${Buffer.from('public-fake-signature').toString('base64url')}`;
      response.end(JSON.stringify({ access_token: 'public-desktop-access', refresh_token: 'public-desktop-refresh', token_type: 'Bearer', expires_in: 60, id_token: idToken }));
    } else if (url.pathname === '/observations' && request.method === 'GET' && origins.has(origin)) {
      response.end(JSON.stringify(observations));
    } else if (url.pathname === '/report' && request.method === 'POST' && origins.has(origin)) {
      const report: unknown = JSON.parse(await body(request));
      if (
        !report ||
        typeof report !== 'object' ||
        Object.keys(report).length !== fields.length ||
        !fields.every((field) => typeof (report as Record<string, unknown>)[field] === 'boolean')
      )
        throw new Error('invalid public report');
      console.log(`desktop oidc report: ${JSON.stringify(report)}`);
      response.writeHead(204).end();
    } else {
      response.writeHead(404).end('{}');
    }
  } catch {
    if (!response.headersSent) response.writeHead(400);
    response.end('{}');
  }
});
server.listen(port, '127.0.0.1', () => console.log(`desktop public OP ready port=${port}`));
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    server.closeAllConnections();
    server.close();
  });
}
