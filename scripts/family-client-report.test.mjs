import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { fixtureFromStdin, reportServer, sanitizeDesktopReport, sanitizeReport } from './family-client-report.mjs';

const fixtureSha = '8a2eee1f8da8fcf20c9689deab0dade7b7788a49';
const token = 'public-report-test-fixture';
const report = () => ({
  platform: 'ios',
  osVersion: '27.0',
  reactNativeVersion: '0.86.3',
  baseUrl: 'http://127.0.0.1:8798',
  fixtureSha,
  transportVersion: 'react-native-sse@1.2.1',
  secureStore: true,
  cleared: true,
  cases: [],
  ok: false,
  phase: 'fixture',
});

test('stdin fixture is bounded, not trimmed or echoed', async () => {
  assert.equal((await fixtureFromStdin(Readable.from([token]))) === token, true);
  await assert.rejects(fixtureFromStdin(Readable.from([`${token}\n`])), /fixture-input-contract/);
  await assert.rejects(fixtureFromStdin(Readable.from(['x'.repeat(4097)])), /fixture-input-size/);
});

test('report projection rejects unknown keys, private strings and impossible success', () => {
  assert.equal(sanitizeReport(report(), fixtureSha).ok, false);
  for (const row of [
    { ...report(), token },
    { ...report(), phase: token },
    { ...report(), osVersion: token },
    { ...report(), fixtureSha: '0'.repeat(40) },
    { ...report(), ok: true },
    { ...report(), baseUrl: `http://localhost/?token=${token}` },
  ])
    assert.throws(() => sanitizeReport(row, fixtureSha), /invalid-probe-report/);
});

test('desktop report requires the configured actual origin and records incomplete rows as failed', () => {
  const row = {
    platform: 'macos',
    origin: 'tauri://localhost',
    tauriVersion: '2.12.3',
    baseUrl: 'http://127.0.0.1:8798',
    fixtureSha,
    transportVersion: 'fetch-event-source@2.0.1',
    secureStore: true,
    cleared: true,
    cases: [],
    ok: false,
    phase: 'fixture',
    cookieSessionStatus: 0,
    cookieDenied: false,
    unlistedReadable: false,
    unlistedOriginDenied: false,
  };
  assert.equal(sanitizeDesktopReport(row, fixtureSha, ['tauri://localhost']).ok, false);
  assert.throws(() => sanitizeDesktopReport(row, fixtureSha, []), /invalid-probe-report/);
  assert.throws(() => sanitizeDesktopReport({ ...row, token }, fixtureSha, ['tauri://localhost']), /invalid-probe-report/);
  assert.throws(() => sanitizeDesktopReport({ ...row, ok: true }, fixtureSha, ['tauri://localhost']), /invalid-probe-report/);
});

test('loopback bootstrap stays in memory and only sanitized reports reach disk', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'family-client-report-'));
  const server = reportServer({
    token,
    fixtureSha,
    outDir,
    targetIds: { ios: 'owned-test-simulator' },
    origins: ['tauri://localhost'],
  });
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = `http://127.0.0.1:${server.address().port}`;
    assert.equal((await fetch(`${url}/health`)).status, 204);
    const fixture = await (await fetch(`${url}/fixture`)).json();
    assert.equal(fixture.token === token && fixture.fixtureSha === fixtureSha, true);
    assert.equal(
      (
        await fetch(`${url}/fixture`, {
          headers: { Origin: 'http://unlisted.invalid' },
        })
      ).status,
      403,
    );
    const preflight = await fetch(`${url}/report`, {
      method: 'OPTIONS',
      headers: { Origin: 'tauri://localhost', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'tauri://localhost');
    const allowed = await fetch(`${url}/fixture`, { headers: { Origin: 'tauri://localhost' } });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'tauri://localhost');
    const post = (body) =>
      fetch(`${url}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    assert.equal((await post({ ...report(), token })).status, 422);
    assert.equal((await post({ ...report(), phase: token })).status, 422);
    assert.deepEqual(await readdir(outDir), []);
    assert.equal((await post(report())).status, 204);
    const retained = await readFile(join(outDir, 'ios.json'), 'utf8');
    assert.equal(retained.includes(token), false);
    assert.equal(JSON.parse(retained).targetId, 'owned-test-simulator');
    assert.equal((await post(report())).status, 422);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await rm(outDir, { recursive: true, force: true });
  }
});
