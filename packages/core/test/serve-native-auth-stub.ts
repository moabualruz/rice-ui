import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

const port = Number(process.env.PORT ?? 18789);
const codes = new Map<string, { challenge: string; nonce: string; redirect: string; issuer: string }>();
const fields = ['secureStore', 'pkce', 'nonce', 'state', 'bearer', 'denied', 'rawError', 'safeMessage', 'cleared', 'noTokenUrl', 'ok'];
const server = createServer(async (request, response) => {
  try {
    const origin = `http://${request.headers.host}`;
    const url = new URL(request.url ?? '/', origin);
    response.setHeader('cache-control', 'no-store');
    response.setHeader('content-type', 'application/json');
    if (url.pathname === '/health') {
      response.writeHead(204).end();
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
      const redirect = url.searchParams.get('redirect_uri') ?? '';
      if (redirect !== 'riceuiproof://callback' || url.searchParams.get('client_id') !== 'public-native-client' || url.searchParams.get('code_challenge_method') !== 'S256')
        throw new Error('invalid public fixture request');
      const code = randomUUID();
      codes.set(code, { challenge: url.searchParams.get('code_challenge') ?? '', nonce: url.searchParams.get('nonce') ?? '', redirect, issuer: origin });
      const callback = new URL(redirect);
      callback.searchParams.set('code', code);
      callback.searchParams.set('state', url.searchParams.get('state') ?? '');
      response.setHeader('content-type', 'text/html');
      response.end(
        `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Public fixture OP</title><h1>Public fixture OP</h1><a style="font-size:24px" href="${callback.href.replaceAll('&', '&amp;')}">Authorize public fixture</a></html>`,
      );
    } else if (url.pathname === '/token' && request.method === 'POST') {
      let body = '';
      for await (const chunk of request) {
        body += chunk;
        if (body.length > 8192) throw new Error('invalid public fixture request');
      }
      const parameters = new URLSearchParams(body);
      const grant = codes.get(parameters.get('code') ?? '');
      codes.delete(parameters.get('code') ?? '');
      if (
        !grant ||
        parameters.get('redirect_uri') !== grant.redirect ||
        createHash('sha256')
          .update(parameters.get('code_verifier') ?? '')
          .digest('base64url') !== grant.challenge
      ) {
        response.writeHead(400).end(JSON.stringify({ error: 'invalid_grant' }));
        return;
      }
      const now = Math.floor(Date.now() / 1000);
      const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
      const claims = { iss: grant.issuer, aud: 'public-native-client', sub: 'public-subject', exp: now + 60, iat: now, nonce: grant.nonce };
      const idToken = `${encode({ alg: 'RS256' })}.${encode(claims)}.${Buffer.from('public-fake-signature').toString('base64url')}`;
      response.end(JSON.stringify({ access_token: 'public-native-access', refresh_token: 'public-native-refresh', token_type: 'Bearer', expires_in: 60, id_token: idToken }));
    } else if (url.pathname === '/api/me') {
      if (request.headers.authorization !== 'Bearer public-native-access') response.writeHead(401).end('{}');
      else response.end(JSON.stringify({ authenticated: true }));
    } else if (url.pathname === '/api/deny') {
      response.writeHead(403).end(JSON.stringify({ class: 'denied', code: 'session-revoked', message: 'removed public-native-access', correlationId: 'public-native-proof' }));
    } else if (url.pathname === '/report' && request.method === 'POST') {
      let body = '';
      for await (const chunk of request) {
        body += chunk;
        if (body.length > 1024) throw new Error('invalid public report');
      }
      const report = JSON.parse(body) as Record<string, unknown>;
      if (
        !report ||
        typeof report !== 'object' ||
        Object.keys(report).length !== fields.length + 1 ||
        !['ios', 'android'].includes(String(report.platform)) ||
        !fields.every((field) => typeof report[field] === 'boolean')
      )
        throw new Error('invalid public report');
      console.log(`native auth report: ${JSON.stringify(report)}`);
      response.writeHead(204).end();
    } else {
      response.writeHead(404).end('{}');
    }
  } catch {
    if (!response.headersSent) response.writeHead(400);
    response.end('{}');
  }
});
server.listen(port, '127.0.0.1', () => console.log(`native public OP ready port=${port}`));
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    server.closeAllConnections();
    server.close();
  });
}
