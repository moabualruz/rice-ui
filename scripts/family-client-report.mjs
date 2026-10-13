import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const CASES = ['replay', 'blocked', 'expired', 'revoked', 'stale-cursor', 'held-revoke'];
const fail = () => {
  throw new Error('invalid-probe-report');
};
function record(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some((key) => !keys.includes(key))) fail();
  return value;
}
function member(value, allowed) {
  if (!allowed.includes(value)) fail();
  return value;
}
function bool(value) {
  if (typeof value !== 'boolean') fail();
  return value;
}
function count(value, max = 16) {
  if (!Number.isInteger(value) || value < 0 || value > max) fail();
  return value;
}
function version(value) {
  if (typeof value !== 'string' || !/^\d+(?:\.\d+){0,3}$/.test(value)) fail();
  return value;
}
function failure(value) {
  if (value === null) return null;
  const row = record(value, ['class', 'code', 'retry', 'currentVersion']);
  const retry = record(row.retry, ['retryable']);
  return {
    class: member(row.class, ['denied', 'stale-version', 'unavailable-backend']),
    code: member(row.code, ['session-expired', 'session-revoked', 'cursor-unavailable', 'stream-blocked', 'stream-capacity', 'stream-unsupported']),
    retry: { retryable: bool(retry.retryable) },
    ...(row.currentVersion === undefined ? {} : { currentVersion: member(row.currentVersion, ['3']) }),
  };
}
function observation(value, origins = []) {
  const row = record(value, ['method', 'path', 'origin', 'authorization', 'cookie', 'lastEventId', 'status']);
  return {
    method: member(row.method, ['GET', 'OPTIONS']),
    path: member(row.path, ['/probe/bearer/events', '/probe/bearer/poll']),
    origin: member(row.origin, ['', ...origins]),
    authorization: bool(row.authorization),
    cookie: bool(row.cookie),
    lastEventId: member(row.lastEventId, ['', '1', '2', '3', '4']),
    status: member(row.status, [200, 204, 401, 403, 409, 503]),
  };
}
function probeCase(value, origins = []) {
  const row = record(value, ['name', 'ids', 'opens', 'retries', 'status', 'transport', 'error', 'observations', 'cleaned']);
  if (!Array.isArray(row.ids) || row.ids.length > 3 || !Array.isArray(row.observations) || row.observations.length > 16) fail();
  return {
    name: member(row.name, CASES),
    ids: row.ids.map((id) => member(id, ['1', '2', '3'])),
    opens: count(row.opens),
    retries: count(row.retries, 2),
    status: member(row.status, [0, 200, 401, 403, 409, 503]),
    transport: member(row.transport, ['sse', 'poll']),
    error: failure(row.error),
    observations: row.observations.map((item) => observation(item, origins)),
    cleaned: bool(row.cleaned),
  };
}
export function sanitizeReport(value, fixtureSha) {
  const row = record(value, ['platform', 'osVersion', 'reactNativeVersion', 'baseUrl', 'fixtureSha', 'transportVersion', 'secureStore', 'cleared', 'cases', 'ok', 'phase']);
  if (!Array.isArray(row.cases) || row.cases.length > CASES.length) fail();
  const platform = member(row.platform, ['ios', 'android']);
  const report = {
    platform,
    osVersion: version(row.osVersion),
    reactNativeVersion: version(row.reactNativeVersion),
    baseUrl: member(row.baseUrl, [platform === 'ios' ? 'http://127.0.0.1:8798' : 'http://10.0.2.2:8798']),
    fixtureSha: member(row.fixtureSha, ['', fixtureSha]),
    transportVersion: member(row.transportVersion, ['react-native-sse@1.2.1']),
    secureStore: bool(row.secureStore),
    cleared: bool(row.cleared),
    cases: row.cases.map((item) => probeCase(item)),
    ok: bool(row.ok),
    phase: member(row.phase, ['fixture', ...CASES]),
  };
  if (report.cases.some((item, index) => item.name !== CASES[index])) fail();
  if (
    report.ok &&
    (report.cases.length !== CASES.length || report.cases.some((item) => !item.cleaned) || !report.secureStore || !report.cleared || report.fixtureSha !== fixtureSha)
  )
    fail();
  return report;
}
export function sanitizeDesktopReport(value, fixtureSha, origins) {
  const row = record(value, [
    'platform',
    'origin',
    'tauriVersion',
    'baseUrl',
    'fixtureSha',
    'transportVersion',
    'secureStore',
    'cleared',
    'cases',
    'ok',
    'phase',
    'cookieSessionStatus',
    'cookieDenied',
    'unlistedReadable',
    'unlistedBrowserAttemptObserved',
    'unlistedOriginDenied',
  ]);
  if (!Array.isArray(row.cases) || row.cases.length > CASES.length) fail();
  const report = {
    platform: member(row.platform, ['macos', 'linux', 'windows']),
    origin: member(row.origin, origins),
    tauriVersion: version(row.tauriVersion),
    baseUrl: member(row.baseUrl, ['http://127.0.0.1:8798']),
    fixtureSha: member(row.fixtureSha, ['', fixtureSha]),
    transportVersion: member(row.transportVersion, ['fetch-event-source@2.0.1']),
    secureStore: bool(row.secureStore),
    cleared: bool(row.cleared),
    cases: row.cases.map((item) => probeCase(item, origins)),
    ok: bool(row.ok),
    phase: member(row.phase, ['fixture', 'cookie', 'unlisted', ...CASES]),
    cookieSessionStatus: member(row.cookieSessionStatus, [0, 403]),
    cookieDenied: bool(row.cookieDenied),
    unlistedReadable: bool(row.unlistedReadable),
    unlistedBrowserAttemptObserved: bool(row.unlistedBrowserAttemptObserved),
    unlistedOriginDenied: bool(row.unlistedOriginDenied),
  };
  if (report.cases.some((item, index) => item.name !== CASES[index])) fail();
  if (
    report.ok &&
    (report.cases.length !== CASES.length ||
      !report.secureStore ||
      !report.cleared ||
      report.fixtureSha !== fixtureSha ||
      report.cookieSessionStatus !== 403 ||
      !report.cookieDenied ||
      report.unlistedReadable ||
      !report.unlistedBrowserAttemptObserved ||
      !report.unlistedOriginDenied)
  )
    fail();
  return report;
}

export async function fixtureFromStdin(input) {
  let value = '';
  const timeout = setTimeout(() => input.destroy(new Error('fixture-input-timeout')), 5000);
  try {
    for await (const chunk of input) {
      value += chunk.toString('utf8');
      if (Buffer.byteLength(value) > 4096) throw new Error('fixture-input-size');
    }
    if (!value || /[\r\n]/.test(value) || value.includes(String.fromCharCode(0))) throw new Error('fixture-input-contract');
    return value;
  } finally {
    clearTimeout(timeout);
  }
}
export function unlistedFixtureProxy(upstreamUrl) {
  const upstream = new URL(upstreamUrl);
  if (upstream.protocol !== 'http:' || upstream.hostname !== '127.0.0.1' || upstream.pathname !== '/' || upstream.search || upstream.hash || upstream.username || upstream.password)
    throw new Error('unlisted-upstream-contract');
  const attempts = new Map();
  const begin = (origin) => {
    if (attempts.size >= 8) throw new Error('unlisted-attempt-limit');
    const id = randomUUID();
    attempts.set(id, { origin, browserAttemptObserved: false, originDenied: false });
    return id;
  };
  const observed = (id, origin) => {
    const attempt = attempts.get(id);
    if (!attempt || attempt.origin !== origin) return { browserAttemptObserved: false, originDenied: false };
    return { browserAttemptObserved: attempt.browserAttemptObserved, originDenied: attempt.originDenied };
  };
  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    const id = request.url?.match(/^\/probe\/bearer\/poll\/([a-f0-9-]{36})$/u)?.[1];
    const attempt = attempts.get(id);
    if (!attempt || request.headers.origin !== attempt.origin || !['GET', 'OPTIONS'].includes(request.method)) {
      response.writeHead(404).end();
      return;
    }
    attempt.browserAttemptObserved = true;
    try {
      const headers = Object.fromEntries(Object.entries(request.headers).filter(([key]) => !['host', 'connection', 'content-length'].includes(key)));
      const denied = await fetch(new URL('/probe/bearer/poll', upstream), { method: request.method, headers, redirect: 'error', signal: AbortSignal.timeout(3000) });
      const body = await denied.text();
      if (Buffer.byteLength(body) > 4096) throw new Error('unlisted-response-size');
      const error = JSON.parse(body);
      attempt.originDenied ||= denied.status === 403 && error.class === 'denied' && error.code === 'origin-denied';
      for (const key of ['content-type', 'access-control-allow-origin', 'access-control-allow-methods', 'access-control-allow-headers', 'vary']) {
        const value = denied.headers.get(key);
        if (value) response.setHeader(key, value);
      }
      response.writeHead(denied.status).end(body);
    } catch {
      response.writeHead(503).end();
    }
  });
  server.requestTimeout = 5000;
  server.headersTimeout = 5000;
  server.timeout = 5000;
  return { server, begin, observed };
}
export function reportServer({ token, fixtureSha, outDir, targetIds = {}, origins = [], unlisted }) {
  if (!token || !/^[a-f0-9]{40}$/.test(fixtureSha)) throw new Error('fixture-input-contract');
  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    const origin = request.headers.origin;
    if (origin && !origins.includes(origin)) {
      response.writeHead(403).end();
      return;
    }
    if (origin) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Vary', 'Origin');
      if (request.method === 'OPTIONS') {
        if (!['GET', 'POST'].includes(request.headers['access-control-request-method'])) {
          response.writeHead(403).end();
          return;
        }
        const headers = String(request.headers['access-control-request-headers'] ?? '')
          .toLowerCase()
          .split(',')
          .map((header) => header.trim())
          .filter(Boolean);
        if (headers.some((header) => header !== 'content-type')) {
          response.writeHead(403).end();
          return;
        }
        response.setHeader('Access-Control-Allow-Methods', 'GET, POST');
        response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        response.writeHead(204).end();
        return;
      }
    }
    if (origin && request.method === 'GET' && request.url === '/unlisted-start') {
      try {
        const id = unlisted.begin(origin);
        response.setHeader('Content-Type', 'application/json');
        response.end(JSON.stringify({ id }));
      } catch {
        response.writeHead(503).end();
      }
      return;
    }
    const attemptId = request.url?.match(/^\/unlisted-observed\/([a-f0-9-]{36})$/u)?.[1];
    if (origin && request.method === 'GET' && attemptId) {
      if (!unlisted) {
        response.writeHead(503).end();
        return;
      }
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify(unlisted.observed(attemptId, origin)));
      return;
    }
    if (request.method === 'GET' && request.url === '/health') {
      response.writeHead(204).end();
      return;
    }
    if (request.method === 'GET' && request.url === '/fixture') {
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify({ token, fixtureSha }));
      return;
    }
    if (request.method !== 'POST' || request.url !== '/report') {
      response.writeHead(404).end();
      return;
    }
    try {
      if (request.headers['content-type'] !== 'application/json') fail();
      let body = '';
      for await (const chunk of request) {
        body += chunk.toString('utf8');
        if (Buffer.byteLength(body) > 65536) fail();
      }
      // Reject even whitelisted fields if they contain the in-memory fixture credential.
      if (body.includes(token)) fail();
      const input = JSON.parse(body);
      const report = ['macos', 'linux', 'windows'].includes(input.platform) ? sanitizeDesktopReport(input, fixtureSha, origins) : sanitizeReport(input, fixtureSha);
      const path = join(outDir, `${report.platform}.json`);
      await writeFile(path, `${JSON.stringify({ ...report, targetId: targetIds[report.platform] ?? null }, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
      response.writeHead(204).end();
      console.log(`family-client-report platform=${report.platform} ok=${report.ok} retained=true`);
      server.emit('report-retained', report);
    } catch {
      response.writeHead(422).end();
    }
  });
  server.requestTimeout = 5000;
  server.headersTimeout = 5000;
  server.timeout = 5000;
  return server;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const { values } = parseArgs({
      options: {
        'out-dir': { type: 'string' },
        'fixture-sha': { type: 'string' },
        port: { type: 'string', default: '18798' },
        'ios-device': { type: 'string' },
        'android-device': { type: 'string' },
        'probe-origin': { type: 'string', multiple: true, default: [] },
      },
    });
    if (!values['out-dir']) throw new Error('out-dir-required');
    const port = Number(values.port);
    if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('port-contract');
    const token = await fixtureFromStdin(process.stdin);
    const server = reportServer({
      token,
      fixtureSha: values['fixture-sha'],
      outDir: resolve(values['out-dir']),
      origins: values['probe-origin'].map((origin) => member(origin, ['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost'])),
      targetIds: {
        ios: values['ios-device'],
        android: values['android-device'],
      },
    });
    server.once('error', () => {
      console.error('family-client-server-failed');
      process.exitCode = 1;
    });
    const shutdown = () => {
      server.close();
      server.closeAllConnections();
    };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
    server.listen(port, '127.0.0.1', () => console.log(`family-client-server pid=${process.pid} port=${port} ready=true`));
  } catch {
    console.error('family-client-server-setup-failed');
    process.exitCode = 1;
  }
}
