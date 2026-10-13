import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';

export const CATALOG_TARGET = '37559d00483c9781a71b2a8edb63e4849b0811e1';
export const OWNER_DESCRIPTOR = {
  product: 'rice-catalog',
  label: 'Open Catalog owner context',
  object: { kind: 'catalog.project', id: 'p1' },
  project: 'p1',
  version: '1',
  href: 'https://catalog.example.org/projects/p1/versions/1',
  action: 'view',
  authentication: 'owner',
};
export function validateOwnerDescriptor(value) {
  assert.deepEqual(value, OWNER_DESCRIPTOR);
  return true;
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function unusedPort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolveClose, reject) => server.close((error) => (error ? reject(error) : resolveClose())));
  return port;
}
async function stopProcess(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  child.kill('SIGTERM');
  const timer = setTimeout(() => child.kill('SIGKILL'), 5000);
  try {
    await exited;
  } finally {
    clearTimeout(timer);
  }
}
async function verifySource(source, repository) {
  const files = ['web/app/e2e/identity-fixture.ts', 'web/app/e2e/server.ts'];
  for (const file of files) {
    const expected = execFileSync('git', ['-C', repository, 'show', `${CATALOG_TARGET}:${file}`], { stdio: ['ignore', 'pipe', 'pipe'] });
    assert.equal(hash(await readFile(join(source, file))), hash(expected));
  }
  return execFileSync('git', ['-C', repository, 'rev-parse', `${CATALOG_TARGET}^{tree}`], { encoding: 'utf8' }).trim();
}

export async function runOwnerProof({ source, repository, binary, outDir }) {
  assert.equal((await stat(outDir)).isDirectory(), true);
  const sourceTree = await verifySource(source, repository);
  const binarySha256 = hash(await readFile(binary));
  const scope = randomUUID();
  const scratch = await mkdtemp(join(tmpdir(), 'rice-ui-owner-proof-'));
  const report = {
    schema: 'rice-ui-owner-proof/v1',
    target: CATALOG_TARGET,
    sourceTree,
    binarySha256,
    descriptor: OWNER_DESCRIPTOR,
    descriptorDelivered: false,
    ownerSideContextApplied: false,
    sessionBefore: 0,
    sessionAfter: 0,
    freshCookies: false,
    pkceS256: false,
    expectedSubject: false,
    ownerProfile: false,
    panelCredentialForwarded: false,
    ownerScreenVisible: false,
    credentialsAbsentFromOutput: false,
    cleanup: false,
    ok: false,
    phase: 'fixture-build',
  };
  let fixture;
  let browser;
  let context;
  let server;
  let failed = false;
  try {
    process.env.RICE_CATALOG_BIN = resolve(binary);
    process.env.RICE_CATALOG_IDENTITY_SCOPE = scope;
    const modulePath = join(scratch, 'identity-fixture.mjs');
    await build({
      entryPoints: [join(source, 'web/app/e2e/identity-fixture.ts')],
      bundle: true,
      platform: 'node',
      format: 'esm',
      outfile: modulePath,
      logLevel: 'silent',
    });
    console.info(
      JSON.stringify({ event: 'owner-proof-start', pid: process.pid, birth: execFileSync('ps', ['-p', String(process.pid), '-o', 'lstart='], { encoding: 'utf8' }).trim(), scope }),
    );
    report.phase = 'fixture-start';
    const { startIdentityFixture } = await import(pathToFileURL(modulePath).href);
    fixture = await startIdentityFixture();
    const issuer = fixture.direct;
    const ownerOrigin = new URL(issuer.catalogURL).origin;
    assert.equal(ownerOrigin, issuer.catalogURL);
    const port = await unusedPort();
    server = spawn(process.execPath, [join(root, 'packages/web/scripts/serve-static.mjs'), join(root, 'packages/web/storybook-static'), String(port)], {
      cwd: root,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    await Promise.race([
      once(server.stdout, 'data', { signal: AbortSignal.timeout(10_000) }),
      once(server, 'exit').then(() => {
        throw new Error('catalog-static-exited');
      }),
    ]);
    console.info(
      JSON.stringify({ event: 'owner-proof-static', pid: server.pid, birth: execFileSync('ps', ['-p', String(server.pid), '-o', 'lstart='], { encoding: 'utf8' }).trim() }),
    );
    report.phase = 'browser-start';
    browser = await chromium.launch({ headless: true });
    context = await browser.newContext();
    assert.equal((await context.cookies(ownerOrigin)).length, 0);
    report.sessionBefore = (await context.request.get(`${ownerOrigin}/session`)).status();
    assert.equal(report.sessionBefore, 401);
    const page = await context.newPage();
    const output = [];
    page.on('console', (message) => output.push(message.text()));
    page.on('pageerror', (error) => output.push(error.message));
    const authorizationURL = new URL(issuer.authorizationEndpoint);
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.origin === ownerOrigin && request.headers().authorization) report.panelCredentialForwarded = true;
      if (url.origin === authorizationURL.origin && url.pathname === authorizationURL.pathname && url.searchParams.get('client_id') === issuer.clientID) {
        report.pkceS256 =
          url.searchParams.get('response_type') === 'code' &&
          url.searchParams.get('code_challenge_method') === 'S256' &&
          (url.searchParams.get('code_challenge')?.length ?? 0) >= 43;
      }
      if (url.origin === ownerOrigin && url.pathname === '/auth/oidc/callback') {
        const code = url.searchParams.get('code');
        if (code) fixture.remember(code);
      }
    });
    await page.exposeFunction('riceUiOwnerProof', (descriptor) => {
      validateOwnerDescriptor(descriptor);
      report.descriptorDelivered = true;
      return ownerOrigin;
    });
    await page.addInitScript(() => {
      window.addEventListener('rice-ui-open-owner', async (event) => {
        const target = await window.riceUiOwnerProof(event.detail);
        window.location.assign(target);
      });
    });
    report.phase = 'panel-navigation';
    await page.goto(`http://127.0.0.1:${port}/iframe.html?id=federation-linked-context--owner-authentication&viewMode=story`);
    await page.getByRole('region', { name: 'Linked context', exact: true }).waitFor();
    await page.getByRole('link', { name: OWNER_DESCRIPTOR.label, exact: true }).click();
    await page.waitForURL((url) => url.origin === ownerOrigin);
    assert.equal(report.descriptorDelivered, true);
    report.phase = 'fresh-owner-login';
    await page.getByRole('link', { name: 'Sign in with your identity provider', exact: true }).click();
    await page.locator('#login').fill(issuer.username);
    await page.locator('#password').fill(issuer.password);
    await page.locator('#submit-login').click();
    await page.waitForURL((url) => url.origin === ownerOrigin && url.pathname !== '/auth/oidc/callback', { timeout: 30_000 });
    await page.getByRole('navigation', { name: 'Screens', exact: true }).waitFor();
    report.ownerScreenVisible = true;
    const response = await context.request.get(`${ownerOrigin}/session`);
    report.sessionAfter = response.status();
    assert.equal(report.sessionAfter, 200);
    const session = await response.json();
    report.expectedSubject = session.subject === issuer.subject;
    report.ownerProfile = session.profile === 'team' && session.roles.includes('viewer');
    fixture.remember(session.csrfToken);
    const cookies = await context.cookies(ownerOrigin);
    report.freshCookies = cookies.length > 0;
    for (const cookie of cookies) fixture.remember(cookie.value);
    for (const text of [...output, issuer.logs(), fixture.broker.logs()]) fixture.canary(text);
    report.credentialsAbsentFromOutput = true;
    assert.equal(report.pkceS256 && report.expectedSubject && report.ownerProfile && report.freshCookies, true);
    assert.equal(report.panelCredentialForwarded, false);
    report.ok = true;
    report.phase = 'complete';
  } catch {
    failed = true;
  } finally {
    let cleaned = true;
    for (const close of [() => context?.close(), () => browser?.close(), () => stopProcess(server), () => fixture?.stop()]) {
      try {
        await close();
      } catch {
        cleaned = false;
      }
    }
    try {
      await rm(scratch, { recursive: true, force: true });
    } catch {
      cleaned = false;
    }
    report.cleanup = cleaned;
    report.ok &&= cleaned && !failed;
    await writeFile(join(outDir, 'owner-authentication.json'), `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    console.info(JSON.stringify({ event: 'owner-proof-result', ok: report.ok, phase: report.phase, cleanup: report.cleanup }));
  }
  if (!report.ok) throw new Error(`owner-proof-failed:${report.phase}`);
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: { 'catalog-source': { type: 'string' }, 'catalog-repository': { type: 'string' }, 'catalog-binary': { type: 'string' }, 'out-dir': { type: 'string' } },
  });
  for (const key of ['catalog-source', 'catalog-repository', 'catalog-binary', 'out-dir']) assert.equal(typeof values[key], 'string', `${key} is required`);
  await runOwnerProof({
    source: resolve(values['catalog-source']),
    repository: resolve(values['catalog-repository']),
    binary: resolve(values['catalog-binary']),
    outDir: resolve(values['out-dir']),
  });
}
