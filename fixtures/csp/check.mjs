import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { assertInstalled, assertNegativeObservation, assertPositiveObservation, assertStaticHtml, CSP, NEGATIVE_CASES, SUPPORTED, sha256 } from './contract.mjs';

const dir = dirname(fileURLToPath(import.meta.url));
const input = JSON.parse(readFileSync(join(dir, 'proof-input.json'), 'utf8'));
const installed = assertInstalled(dir, input);
function run(path, args) {
  const result = spawnSync(process.execPath, [path, ...args], {
    cwd: dir,
    encoding: 'utf8',
    timeout: 120_000,
    maxBuffer: 4 * 1024 * 1024,
  });
  assert.equal(result.status, 0, `${path} failed (${result.error?.code ?? result.signal ?? result.status}):\n${result.stdout ?? ''}${result.stderr ?? ''}`);
}
run('node_modules/typescript/bin/tsc', ['--noEmit']);
run('node_modules/vite/bin/vite.js', ['build']);
const dist = join(dir, 'dist');
let html = readFileSync(join(dist, 'index.html'), 'utf8');
assertStaticHtml(html);
const assetNames = readdirSync(join(dist, 'assets'));
assert.ok(
  assetNames.every((name) => /-[\w-]{8,}\.[\w.]+$/.test(name)),
  'asset names must be hashed',
);
assert.ok(
  assetNames.some((name) => name.endsWith('.woff2')),
  'bundled fonts missing',
);
const css = assetNames
  .filter((name) => name.endsWith('.css'))
  .map((name) => readFileSync(join(dist, 'assets', name), 'utf8'))
  .join('\n');
assert.match(css, /data-theme/, 'token theme CSS missing');
assert.match(css, /\.rui[a-z0-9]{3,}/, 'extracted StyleX CSS of the kit missing');
assert.doesNotMatch(css, /url\(["']?data:/, 'font/data assets must not be inlined');
const probe = Buffer.from(`window.__csp = { violations: [], styles: [], collecting: true };
document.addEventListener('securitypolicyviolation', (event) => window.__csp.violations.push({ directive: event.effectiveDirective, blocked: event.blockedURI, policy: event.originalPolicy, disposition: event.disposition }));
new MutationObserver((records) => {
  if (!window.__csp.collecting) return;
  for (const record of records) {
    if (record.type === 'attributes') {
      window.__csp.styles.push({ tag: record.target.tagName, id: record.target.id, style: record.target.getAttribute('style') });
      continue;
    }
    const nodes = [...record.addedNodes];
    for (const node of nodes) {
      if (!(node instanceof Element)) continue;
      const styles = [...(node.matches('style, [style]') ? [node] : []), ...node.querySelectorAll('style, [style]')];
      for (const element of styles) window.__csp.styles.push({ tag: element.tagName, id: element.id, style: element.getAttribute('style') });
    }
  }
}).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] });
`);
const probeName = `probe-${sha256(probe).slice(0, 16)}.js`;
writeFileSync(join(dist, 'assets', probeName), probe);
html = html.replace('<head>', `<head><script src="./assets/${probeName}"></script>`);
assertStaticHtml(html);
writeFileSync(join(dist, 'index.html'), html);
const axe = readFileSync(join(dir, 'node_modules/axe-core/axe.min.js'));
const axeName = `axe-${sha256(axe).slice(0, 16)}.js`;
writeFileSync(join(dist, 'assets', axeName), axe);
const assets = [...assetNames, probeName, axeName].map((name) => ({
  name,
  sha256: sha256(readFileSync(join(dist, 'assets', name))),
}));
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
};
const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://127.0.0.1').pathname;
  response.setHeader('Content-Security-Policy', CSP);
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Cache-Control', 'no-store');
  let body;
  let type;
  if (path === '/nested/csp/') {
    body = Buffer.from(html);
    type = '.html';
  } else if (path === '/nested/csp/enforcement') {
    body = Buffer.from(
      `<!doctype html><html lang="en"><head><title>CSP enforcement control</title><script src="./assets/${probeName}"></script><style>body { color: rgb(1, 2, 3) }</style></head><body><main><h1>Policy enforcement</h1><script>window.__inlineExecuted = true</script></main></body></html>`,
    );
    type = '.html';
  } else if (path.startsWith('/nested/csp/assets/') && assets.some((asset) => path === `/nested/csp/assets/${asset.name}`)) {
    const name = path.slice('/nested/csp/assets/'.length);
    body = readFileSync(join(dist, 'assets', name));
    type = extname(name);
  } else {
    response.writeHead(404).end();
    return;
  }
  response.setHeader('Content-Type', mime[type]);
  response.end(body);
});
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});
const url = `http://127.0.0.1:${server.address().port}/nested/csp/`;
console.log(`CSP fixture: owned HTTP server in PID ${process.pid}, ${url}`);
const results = [];
const failures = [];
let browser;
let cleanupPromise;
function cleanup() {
  cleanupPromise ??= (async () => {
    try {
      await browser?.close();
    } finally {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  })();
  return cleanupPromise;
}
const signals = new Map(
  ['SIGINT', 'SIGTERM'].map((signal) => [
    signal,
    () =>
      cleanup().then(
        () => process.exit(signal === 'SIGINT' ? 130 : 143),
        () => process.exit(1),
      ),
  ]),
);
for (const [signal, handler] of signals) process.once(signal, handler);

async function observe(page) {
  return page.evaluate(() => ({
    violations: window.__csp.violations,
    styles: window.__csp.styles,
    pressableStyle: Boolean(document.getElementById('react-aria-pressable-style')),
    pressableRules: document.getElementById('react-aria-pressable-style')?.sheet?.cssRules.length ?? 0,
  }));
}
async function open(context, query = '') {
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) => errors.push(`request failed: ${new URL(request.url()).pathname} ${request.failure()?.errorText}`));
  page.on('response', (response) => {
    if (response.status() >= 400 && response.url().includes('/assets/')) errors.push(`asset HTTP ${response.status()}`);
  });
  const response = await page.goto(`${url}${query}`);
  assert.equal(response.status(), 200);
  assert.equal(response.headers()['content-security-policy'], CSP);
  await page.locator('main').waitFor();
  return { page, errors };
}
async function audit(page) {
  await page.evaluate(() => {
    window.__csp.collecting = false;
  });
  await page.addScriptTag({ url: new URL(`assets/${axeName}`, url).href });
  const violations = await page.evaluate(async () =>
    (await window.axe.run(document)).violations.map((entry) => ({
      id: entry.id,
      impact: entry.impact,
      nodes: entry.nodes.length,
    })),
  );
  assert.deepEqual(violations, [], 'axe accessibility violations');
  return violations;
}
async function exercise(page, touch) {
  const status = page.getByRole('status').filter({ hasText: /^Activated/ });
  let count = 0;
  const activate = async (button) => {
    if (touch) await button.tap();
    else await button.click();
    count += 1;
    await page.waitForFunction((expected) => document.querySelector('section[aria-label="Button contract"] [role="status"]').textContent === `Activated ${expected} times`, count);
  };
  for (const name of [
    'Default action',
    'Primary action',
    'Ghost action',
    'Danger action',
    'Small action',
    'Key action Enter',
    'success notice action',
    'info notice action',
    'warn notice action',
    'danger notice action',
  ]) {
    await activate(page.getByRole('button', { name, exact: true }));
  }
  // The shared Button contract on the same strict page: onPress and the deprecated ActionButton alias activate, a pending
  // button stays focusable, says aria-disabled and does not activate (docs/CSP.md).
  for (const name of ['Press action', 'Alias action']) await activate(page.getByRole('button', { name, exact: true }));
  const pending = page.getByRole('button', { name: 'Pending action', exact: true });
  assert.equal(await pending.getAttribute('aria-disabled'), 'true', 'pending button is not aria-disabled');
  // aria-disabled makes Playwright wait for an enabled element; force the press to prove it is ignored.
  if (touch) await pending.tap({ force: true });
  else await pending.click({ force: true });
  assert.equal(await status.textContent(), `Activated ${count} times`, 'pending button activated');
  assert.equal(await page.getByRole('button', { name: 'Disabled action', exact: true }).isDisabled(), true);
  await page.evaluate(() => document.querySelector('button[disabled]').click());
  assert.equal(await status.textContent(), `Activated ${count} times`, 'disabled button activated');
  const toggle = page.getByRole('button', {
    name: 'Toggle notice',
    exact: true,
  });
  if (touch) await toggle.tap();
  else await toggle.click();
  await page.getByText('Transient notice', { exact: true }).waitFor();
  const dismiss = page.getByRole('button', {
    name: 'Dismiss notice',
    exact: true,
  });
  if (touch) await dismiss.tap();
  else await dismiss.click();
  await page.getByText('Transient notice', { exact: true }).waitFor({ state: 'detached' });
  if (!touch) {
    await page.getByRole('button', { name: 'Default action', exact: true }).focus();
    const tabOrder = [
      'Primary action',
      'Ghost action',
      'Danger action',
      'Small action',
      'Toggle notice',
      'Key action Enter',
      'success notice action',
      'info notice action',
      'warn notice action',
      'danger notice action',
    ];
    for (const name of tabOrder) {
      await page.keyboard.press('Tab');
      assert.equal(await page.getByRole('button', { name, exact: true }).evaluate((element) => element === document.activeElement), true, `incorrect Tab order at ${name}`);
    }
    for (const name of ['Default action', 'Primary action', 'Ghost action', 'Danger action', 'Small action', 'Key action Enter']) {
      const button = page.getByRole('button', { name, exact: true });
      await button.focus();
      await page.keyboard.press('Enter');
      count += 1;
      await page.keyboard.press('Space');
      count += 1;
      await page.waitForFunction(
        (expected) => document.querySelector('section[aria-label="Button contract"] [role="status"]').textContent === `Activated ${expected} times`,
        count,
      );
    }
  }
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'horizontal overflow');
  assertPositiveObservation(await observe(page));
  assert.equal(await page.locator('style, [style]').count(), 0, 'inline style exists in supported DOM');
  return {
    activations: count,
    keyboard: touch ? null : { tabOrder: true, enterAndSpace: true, disabledSkipped: true },
    touch,
  };
}

try {
  for (const asset of assets) {
    const response = await fetch(new URL(`assets/${asset.name}`, url), {
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-security-policy'), CSP);
    assert.equal(sha256(Buffer.from(await response.arrayBuffer())), asset.sha256, 'served asset bytes differ from build');
  }
  browser = await chromium.launch(process.env.RICE_UI_CHROMIUM_EXECUTABLE ? { executablePath: process.env.RICE_UI_CHROMIUM_EXECUTABLE } : {});
  for (const theme of ['observatory', 'atelier', 'terminal']) {
    for (const mode of ['light', 'dark']) {
      for (const width of [375, 1280]) {
        const context = await browser.newContext({
          viewport: { width, height: 900 },
        });
        const { page, errors } = await open(context);
        await page.evaluate(
          ({ theme, mode }) => {
            document.documentElement.dataset.theme = theme;
            document.documentElement.dataset.mode = mode;
          },
          { theme, mode },
        );
        const behavior = await exercise(page, false);
        const axeViolations = await audit(page);
        assert.deepEqual(errors, [], 'browser/loading errors');
        assert.equal((await observe(page)).violations.length, 0, 'audit caused CSP violations');
        results.push({
          kind: 'positive',
          theme,
          mode,
          width,
          ...behavior,
          axeViolations,
          cspViolations: [],
        });
        await context.close();
      }
    }
  }
  const touchContext = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const touch = await open(touchContext);
  const behavior = await exercise(touch.page, true);
  const axeViolations = await audit(touch.page);
  assert.deepEqual(touch.errors, [], 'touch browser/loading errors');
  assert.equal((await observe(touch.page)).violations.length, 0);
  results.push({
    kind: 'positive',
    theme: 'observatory',
    mode: 'light',
    width: 390,
    ...behavior,
    axeViolations,
    cspViolations: [],
  });
  await touchContext.close();
  for (const name of NEGATIVE_CASES) {
    const context = await browser.newContext();
    const { page, errors } = await open(context, `?negative=${name}`);
    if (name === 'dialog') await page.getByRole('dialog', { name: 'Unsupported dialog' }).waitFor();
    if (name === 'popover') await page.getByRole('dialog', { name: 'Unsupported popover' }).waitFor();
    await page.waitForFunction(() => window.__csp.violations.length > 0);
    const observation = await observe(page);
    assertNegativeObservation(observation);
    assert.deepEqual(errors, [], 'negative browser/loading errors');
    results.push({
      kind: 'negative',
      name,
      expectedFailure: 'blocked React Aria pressable stylesheet',
      observation,
    });
    await context.close();
  }
  const policyContext = await browser.newContext();
  const { page: policy } = await open(policyContext, 'enforcement');
  await policy.waitForFunction(() => window.__csp.violations.length >= 2);
  const enforcement = await policy.evaluate(() => ({
    executed: Boolean(window.__inlineExecuted),
    violations: window.__csp.violations,
  }));
  assert.equal(enforcement.executed, false, 'policy permitted inline script execution');
  assert.deepEqual([...new Set(enforcement.violations.map((entry) => entry.directive))].sort(), ['script-src-elem', 'style-src-elem']);
  assert.ok(enforcement.violations.every((entry) => entry.blocked === 'inline' && entry.policy === CSP && entry.disposition === 'enforce'));
  results.push({
    kind: 'negative',
    name: 'policy-enforcement',
    ...enforcement,
  });
  await policyContext.close();
  const observerContext = await browser.newContext();
  const { page: observerPage, errors: observerErrors } = await open(observerContext);
  await observerPage.evaluate(() => {
    const element = document.createElement('span');
    document.querySelector('main').append(element);
    element.style.color = 'red';
    element.removeAttribute('style');
    element.remove();
  });
  await observerPage.waitForFunction(() => window.__csp.styles.length > 0);
  const transient = await observe(observerPage);
  assert.throws(() => assertPositiveObservation(transient), 'observer missed a same-task transient style producer');
  assert.deepEqual(observerErrors, [], 'observer control browser/loading errors');
  results.push({ kind: 'negative', name: 'transient-style-observer', expectedFailure: 'style producer rejected even after same-task removal', observation: transient });
  await observerContext.close();
} catch (error) {
  failures.push(error.message);
  throw error;
} finally {
  const report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    node: process.version,
    csp: CSP,
    supported: SUPPORTED,
    exclusions: 'Every other export and arbitrary child/style composition is unqualified.',
    packages: input.packages.map(({ path: _path, ...entry }) => entry),
    packReportSha256: input.reportSha256,
    fixtureSourceSha256: input.fixtureSourceSha256,
    contractSourceSha256: input.contractSourceSha256,
    checkSourceSha256: input.checkSourceSha256,
    runnerSourceSha256: input.runnerSourceSha256,
    portableLockSourceSha256: input.portableLockSourceSha256,
    ...installed,
    browser: {
      engine: 'chromium',
      version: browser?.version(),
      touch: 'emulated browser touch, not a physical device',
    },
    axeVersion: JSON.parse(readFileSync(join(dir, 'node_modules/axe-core/package.json'), 'utf8')).version,
    reactAriaComponentsVersion: JSON.parse(readFileSync(join(dir, 'node_modules/@moabualruz/rice-ui-web/package.json'), 'utf8')).dependencies['react-aria-components'],
    assets,
    results,
    failures,
  };
  writeFileSync(join(dir, 'csp-report.json'), `${JSON.stringify(report, null, 2)}\n`);
  await cleanup();
  for (const [signal, handler] of signals) process.off(signal, handler);
}
console.log(
  `CSP fixture: ${results.filter((entry) => entry.kind === 'positive').length} positive browser cases, ${results.filter((entry) => entry.kind === 'negative').length} negative controls, zero unexpected CSP or axe violations`,
);
