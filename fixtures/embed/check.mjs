import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const dir = dirname(fileURLToPath(import.meta.url));
const expectedVersion = process.env.RICE_UI_EMBED_VERSION ?? JSON.parse(readFileSync(join(dir, 'node_modules/@moabualruz/rice-ui-core/package.json'), 'utf8')).version;
const csp = "default-src 'self'";
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
for (const name of ['core', 'tokens', 'web']) {
  const installed = join(dir, 'node_modules', '@moabualruz', `rice-ui-${name}`);
  assert.ok(!lstatSync(installed).isSymbolicLink(), `${name} must be an installed tarball, not a workspace link`);
  assert.equal(JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8')).version, expectedVersion, `${name}: wrong candidate version`);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: dir, encoding: 'utf8', timeout: 120_000, ...options });
  assert.equal(result.status, 0, `${command} failed (${result.error?.code ?? result.signal ?? result.status}):\n${result.stdout ?? ''}${result.stderr ?? ''}`);
  return result.stdout;
}

run(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit']);
run(process.execPath, ['node_modules/vite/bin/vite.js', 'build']);
const dist = join(dir, 'dist');
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
assert.ok(scripts.length > 0, 'no external entry script');
for (const [, attributes, content] of scripts) {
  assert.match(attributes, /\bsrc="\.\/assets\/[^"/]+-[\w-]{8,}\.js"/, 'entry script must be relative and hashed');
  assert.equal(content.trim(), '', 'inline scripts are forbidden');
}
assert.match(html, /rel="stylesheet"[^>]*href="\.\/assets\/[^"/]+-[\w-]{8,}\.css"/, 'CSS must be an external relative hashed asset');
assert.doesNotMatch(html, /<style\b|\sstyle=|\son\w+=|(?:src|href)="(?:\/|data:)/i, 'inline styles, handlers or absolute assets are forbidden');
const assets = readdirSync(join(dist, 'assets'));
assert.ok(
  assets.every((name) => /-[\w-]{8,}\.[\w.]+$/.test(name)),
  'all asset filenames must carry a hash',
);
const css = assets.filter((name) => name.endsWith('.css'));
const fonts = assets.filter((name) => name.endsWith('.woff2'));
assert.ok(css.length > 0 && fonts.length > 0, 'extracted CSS and bundled fonts are required');
const allCss = css.map((name) => readFileSync(join(dist, 'assets', name), 'utf8')).join('\n');
assert.match(allCss, /data-theme/, 'token themes are absent');
assert.match(allCss, /@layer|\.x[a-z0-9]{3,}/, 'compiled StyleX rules are absent');
assert.doesNotMatch(allCss, /url\(["']?data:/, 'CSS assets must not be inlined');

// Serve axe as a same-origin external file so the browser proof never disables CSP.
const axe = readFileSync(join(dir, 'node_modules/axe-core/axe.min.js'));
const axeName = `axe-${sha256(axe).slice(0, 16)}.js`;
writeFileSync(join(dist, 'assets', axeName), axe);
const binary = join(dir, process.platform === 'win32' ? 'embedded-ui.exe' : 'embedded-ui');
const compilerScratch = mkdtempSync(join(dir, '.go-build-'));
try {
  run('go', ['build', '-trimpath', '-o', binary, 'main.go'], { env: { ...process.env, CGO_ENABLED: '0', GOTMPDIR: compilerScratch } });
} finally {
  rmSync(compilerScratch, { recursive: true, force: true });
}
const metadata = run('go', ['version', '-m', binary]);
assert.match(metadata, /CGO_ENABLED=0/, 'the executable is not built with CGO disabled');
// Lines of code as gofmt leaves them: without the import block, blank lines and lines that only close a bracket.
const code = readFileSync(join(dir, 'main.go'), 'utf8')
  .replace(/^import \([\s\S]*?^\)$/m, '')
  .split('\n')
  .filter((line) => !/^[\s)}]*$/.test(line));
assert.ok(code.length <= 20, `Go server must be at most 20 lines of code, not ${code.length}`);
const runtimeDir = mkdtempSync(join(dir, '.embed-runtime-'));
const server = spawn(binary, [], { cwd: runtimeDir, stdio: ['ignore', 'pipe', 'pipe'] });
console.log(`embed fixture: owned server PID ${server.pid}; static files embedded, runtime cwd empty`);
let diagnostics = '';
server.stderr.on('data', (chunk) => {
  diagnostics = `${diagnostics}${chunk}`.slice(-4000);
});
let browser;
let cleanupPromise;
function cleanup() {
  cleanupPromise ??= (async () => {
    try {
      await browser?.close();
    } finally {
      if (server.pid && server.exitCode === null && server.signalCode === null) {
        await new Promise((resolve, reject) => {
          const force = setTimeout(() => server.kill('SIGKILL'), 5000);
          const deadline = setTimeout(() => reject(new Error(`owned server ${server.pid} did not exit`)), 10_000);
          server.once('exit', () => {
            clearTimeout(force);
            clearTimeout(deadline);
            resolve();
          });
          server.kill('SIGTERM');
        });
      }
      rmSync(runtimeDir, { recursive: true, force: true });
    }
  })();
  return cleanupPromise;
}
const signals = new Map(
  ['SIGINT', 'SIGTERM'].map((signal) => [
    signal,
    () => {
      cleanup().then(
        () => process.exit(signal === 'SIGINT' ? 130 : 143),
        () => process.exit(1),
      );
    },
  ]),
);
for (const [signal, handler] of signals) process.once(signal, handler);

try {
  const url = await new Promise((resolve, reject) => {
    const lines = createInterface({ input: server.stdout });
    const timer = setTimeout(() => finish(new Error(`server startup timed out: ${diagnostics}`)), 10_000);
    const onError = (error) => finish(error);
    const onExit = (code, signal) => finish(new Error(`server exited (${code ?? signal}): ${diagnostics}`));
    function finish(error, value) {
      clearTimeout(timer);
      lines.close();
      server.off('error', onError);
      server.off('exit', onExit);
      if (error) reject(error);
      else resolve(value);
    }
    lines.on('line', (line) => {
      if (line.startsWith('RICE_UI_EMBED_URL=')) finish(null, line.slice('RICE_UI_EMBED_URL='.length));
    });
    server.once('error', onError);
    server.once('exit', onExit);
  });
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/nested\/ui\/$/);
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-security-policy'), csp);
  for (const name of [...assets, axeName]) {
    const response = await fetch(new URL(`assets/${name}`, url), { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, 200, `${name} was not embedded`);
    assert.equal(response.headers.get('content-security-policy'), csp);
    assert.equal(sha256(Buffer.from(await response.arrayBuffer())), sha256(readFileSync(join(dist, 'assets', name))), `${name}: served bytes differ from build`);
  }
  browser = await chromium.launch({ ...(process.env.RICE_UI_CHROMIUM_EXECUTABLE ? { executablePath: process.env.RICE_UI_CHROMIUM_EXECUTABLE } : {}) });
  const page = await browser.newPage();
  page.setDefaultTimeout(15_000);
  const problems = [];
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (/Content Security Policy|violates.*directive|Refused to/i.test(message.text())) problems.push(message.text());
  });
  page.on('requestfailed', (request) => problems.push(`request failed: ${request.url()} ${request.failure()?.errorText}`));
  page.on('response', (response) => {
    if (response.status() >= 400 && response.url().includes('/assets/')) problems.push(`asset HTTP ${response.status()}: ${response.url()}`);
  });
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => window.__cspViolations.push(`${event.effectiveDirective}: ${event.blockedURI}`));
  });
  let renders = 0;
  let chartToggles = 0;
  const chartNames = ['Observe issues', 'Observe tests group', 'Observe tests stack', 'Observe tests diverge'];
  async function checkCharts(target, activation) {
    assert.equal(await target.getByRole('figure').count(), 4);
    for (const name of chartNames) {
      const figure = target.getByRole('figure', { name, exact: true });
      assert.ok((await figure.locator('[data-plot-data]').count()) > 0, `${name}: no rendered series`);
      assert.ok(
        await figure.locator('[data-plot-data]').evaluateAll((elements) =>
          elements.some((element) => {
            const style = getComputedStyle(element);
            return (style.fill !== 'none' || style.stroke !== 'none') && element.getBoundingClientRect().width > 0;
          }),
        ),
        `${name}: rendered series lost styling`,
      );
      const toggle = figure.getByRole('button', { name: 'View as table', exact: true });
      assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
      if (activation === 'keyboard') {
        await toggle.focus();
        await target.keyboard.press('Enter');
      } else {
        await toggle.tap();
      }
      const back = figure.getByRole('button', { name: 'View as chart', exact: true });
      assert.equal(await back.getAttribute('aria-pressed'), 'true');
      assert.equal(await figure.getByRole('table').count(), 1);
      assert.equal(await figure.locator('[data-plot-data]').count(), 0);
      const table = await figure.getByRole('table').innerText();
      for (const value of name === 'Observe issues' ? ['Date', 'open', 'blocked', '1 Sep', '10', '3'] : ['Run', 'pass', 'fail', 'Run 1', '8', '1'])
        assert.ok(table.includes(value), `${name}: table missing ${value}`);
      chartToggles++;
    }
    const tableViolations = await target.evaluate(async () =>
      (await window.axe.run(document)).violations.map((violation) => `${violation.id} [${violation.impact}] ${violation.nodes.length}`),
    );
    assert.deepEqual(tableViolations, [], 'chart tables failed axe');
    for (const name of chartNames) {
      const back = target.getByRole('figure', { name, exact: true }).getByRole('button', { name: 'View as chart', exact: true });
      if (activation === 'keyboard') {
        await back.focus();
        await target.keyboard.press('Space');
      } else {
        await back.tap();
      }
      assert.equal(await target.getByRole('figure', { name, exact: true }).getByRole('table').count(), 0);
      chartToggles++;
    }
  }
  for (const theme of ['observatory', 'atelier', 'terminal']) {
    for (const mode of ['dark', 'light']) {
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.evaluate(
        ([theme, mode]) => {
          document.documentElement.dataset.theme = theme;
          document.documentElement.dataset.mode = mode;
        },
        [theme, mode],
      );
      const button = page.getByRole('button', { name: 'Save changes' });
      await button.waitFor();
      assert.deepEqual(
        await button.evaluate((element) => {
          const style = getComputedStyle(element);
          return { display: style.display, alignItems: style.alignItems, minHeight: style.minHeight };
        }),
        { display: 'flex', alignItems: 'center', minHeight: '34px' },
        'extracted StyleX CSS did not style the grid item',
      );
      assert.equal(await page.evaluate(() => JSON.parse(document.querySelector('main').dataset.fixture).client), 'function');
      await button.click();
      assert.equal(await page.getByRole('status').textContent(), 'Saved 1 times');
      await page.addScriptTag({ url: new URL(`assets/${axeName}`, url).href });
      const violations = await page.evaluate(async () =>
        (await window.axe.run(document)).violations.map((violation) => `${violation.id} [${violation.impact}] ${violation.nodes.length}`),
      );
      for (const violation of violations) problems.push(`${theme} ${mode}: ${violation}`);
      await checkCharts(page, 'keyboard');
      assert.equal(await page.locator('#react-aria-pressable-style').count(), 0, 'positive chart surface injected unsupported pressable styles');
      const policyViolations = await page.evaluate(() => window.__cspViolations);
      problems.push(...policyViolations);
      assert.equal(await page.locator('script:not([src])').count(), 0, 'inline script appeared at runtime');
      renders++;
    }
  }
  await page.getByRole('link', { name: 'Relative navigation' }).click();
  await page.waitForURL(`${url}?view=relative`);
  await page.getByRole('button', { name: 'Save changes' }).waitFor();
  problems.push(...(await page.evaluate(() => window.__cspViolations)));
  const touch = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } });
  await touch.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => window.__cspViolations.push(`${event.effectiveDirective}: ${event.blockedURI}`));
  });
  await touch.goto(url, { waitUntil: 'networkidle' });
  await touch.addScriptTag({ url: new URL(`assets/${axeName}`, url).href });
  await checkCharts(touch, 'touch');
  problems.push(...(await touch.evaluate(() => window.__cspViolations)));
  await touch.close();
  assert.deepEqual(problems, [], `embedded fixture failed CSP, loading or axe:\n${problems.join('\n')}`);
  const negative = await browser.newPage();
  await negative.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => window.__cspViolations.push({ directive: event.effectiveDirective, blocked: event.blockedURI }));
  });
  await negative.goto(`${url}?unsupported-pressable`, { waitUntil: 'networkidle' });
  await negative.getByRole('button', { name: 'Unsupported pressable' }).waitFor();
  await negative.waitForFunction(() => window.__cspViolations.some((violation) => violation.directive === 'style-src-elem' && violation.blocked === 'inline'));
  assert.equal(await negative.locator('#react-aria-pressable-style').count(), 1, 'negative control did not inject React Aria styles');
  const unsupportedPressable = await negative.evaluate(() => window.__cspViolations);
  await negative.close();
  const report = {
    version: expectedVersion,
    cgoEnabled: false,
    csp,
    base: './',
    servedBase: '/nested/ui/',
    renders,
    chartNames,
    chartToggles,
    touch: true,
    unsupportedPressable,
    packages: Object.fromEntries(
      ['core', 'tokens', 'web'].map((name) => [name, JSON.parse(readFileSync(join(dir, 'node_modules', '@moabualruz', `rice-ui-${name}`, 'package.json'), 'utf8')).version]),
    ),
    axeVersion: JSON.parse(readFileSync(join(dir, 'node_modules/axe-core/package.json'), 'utf8')).version,
    violations: problems,
    binarySha256: sha256(readFileSync(binary)),
    assets: [...assets, axeName],
  };
  writeFileSync(join(dir, 'embed-report.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`embed fixture: ${renders} renders, relative navigation, extracted StyleX CSS and fonts, CSP enforced, axe 0 violations`);
} finally {
  await cleanup();
  for (const [signal, handler] of signals) process.off(signal, handler);
}
