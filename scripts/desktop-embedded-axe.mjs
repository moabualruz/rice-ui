import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function validateReport(report) {
  assert.equal(report.probe, 'rice-ui-embedded-a11y');
  assert.equal(report.ok, true, report.error ?? 'embedded probe failed');
  assert.ok(Number.isInteger(report.expected) && report.expected >= 72);
  assert.equal(report.checked, report.expected, 'not all scoped stories rendered');
  assert.deepEqual(report.violations, [], 'embedded webview had violations');
  assert.match(report.userAgent, /AppleWebKit/);
  assert.match(report.scope, /no keyboard or screen-reader qualification/);
}

export async function runEmbedded(binary, output, timeout = 300_000) {
  assert.equal(process.platform, 'darwin', 'this native embedded probe runner supports macOS only');
  assert.ok(existsSync(binary), 'native macOS binary is required');
  assert.ok(!existsSync(output), 'proof output must be new');
  const binarySha256 = createHash('sha256').update(readFileSync(binary)).digest('hex');
  let app;
  let timer;
  let settle;
  const completed = new Promise((resolve, reject) => {
    settle = { resolve, reject };
  });
  const server = createServer(async (request, response) => {
    response.setHeader('access-control-allow-origin', '*');
    response.setHeader('access-control-allow-headers', 'content-type');
    if (request.method === 'OPTIONS') {
      response.writeHead(204).end();
      return;
    }
    if (request.method !== 'POST' || request.url !== '/report') {
      response.writeHead(404).end();
      return;
    }
    try {
      let body = '';
      for await (const chunk of request) {
        body += chunk;
        assert.ok(body.length < 1_000_000, 'oversized probe report');
      }
      const report = JSON.parse(body);
      writeFileSync(output, `${JSON.stringify({ ...report, binarySha256, origin: request.headers.origin }, null, 2)}\n`);
      response.writeHead(204).end();
      assert.equal(request.headers.origin, 'tauri://localhost', 'report did not come from the embedded origin');
      validateReport(report);
      settle.resolve(report);
    } catch (error) {
      if (!response.headersSent) response.writeHead(400).end();
      settle.reject(error);
    }
  });
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const reporter = `http://127.0.0.1:${server.address().port}`;
    app = spawn(binary, [], {
      env: {
        ...process.env,
        RICE_UI_START_PATH: `accessibility-probe.html?reporter=${encodeURIComponent(reporter)}`,
      },
      stdio: ['ignore', 'inherit', 'inherit'],
    });
    console.log(`embedded-axe: owned native app pid ${app.pid}; binary sha256 ${binarySha256}`);
    app.once('error', (error) => settle.reject(error));
    app.once('exit', (code, signal) => settle.reject(new Error(`native app exited before cleanup (${signal ?? code})`)));
    timer = setTimeout(() => settle.reject(new Error(`native embedded probe deadline ${timeout}ms`)), timeout);
    const report = await completed;
    console.log(`embedded-axe: PASS ${report.checked} renders; 0 violations; ${report.userAgent}`);
    return report;
  } finally {
    clearTimeout(timer);
    if (app?.pid && app.exitCode === null && app.signalCode === null) {
      const exited = new Promise((resolve) => app.once('exit', resolve));
      app.kill('SIGTERM');
      const force = setTimeout(() => app.kill('SIGKILL'), 5000);
      await exited;
      clearTimeout(force);
      console.log(`embedded-axe: owned pid ${app.pid} exited (${app.signalCode ?? app.exitCode})`);
    }
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assert.equal(process.argv.length, 4, 'usage: node scripts/desktop-embedded-axe.mjs <native-binary> <new-report.json>');
    await runEmbedded(resolve(process.argv[2]), resolve(process.argv[3]));
  } catch (error) {
    console.error(error.code ? `embedded-axe: ${error.code}` : error.message);
    process.exitCode = 1;
  }
}
