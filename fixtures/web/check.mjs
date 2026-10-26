// Build, serve and check the web fixture: the build output carries the CSS and the font from the packed tarballs, and
// axe-core 4.14.0 finds no violation in Chromium over the rendered Button, Dialog and DataTable in 3 themes x 2 modes.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { transform as transformCss } from 'lightningcss';
import { chromium } from 'playwright-core';
import { previewPort } from './preview-port.mjs';

const tsc = spawnSync('npx', ['tsc', '--noEmit'], { encoding: 'utf8' });
assert.equal(tsc.status, 0, `tsc failed on the packed declarations:\n${tsc.stdout}${tsc.stderr}`);
console.log('web fixture: the packed declaration files type-check (moduleResolution bundler)');
const build = spawnSync('npx', ['vite', 'build'], { encoding: 'utf8' });
assert.equal(build.status, 0, `vite build failed:\n${build.stdout}${build.stderr}`);
const assets = readdirSync('dist/assets');
const css = assets.filter((f) => f.endsWith('.css'));
const fonts = assets.filter((f) => f.endsWith('.woff2'));
assert.ok(css.length > 0, 'no CSS in the build output');
assert.ok(fonts.length > 0, 'the font from rice-ui-tokens/fonts/* is not in the build output');
const allCss = css.map((f) => readFileSync(`dist/assets/${f}`, 'utf8')).join('\n');
assert.match(allCss, /data-theme/, 'themes.css rules are missing from the build output');
assert.match(allCss, /@layer|\.x[a-z0-9]{3,}/, 'the compiled stylex.css rules are missing from the build output');
const mediaSource = readFileSync('node_modules/@moabualruz/rice-ui-web/src/ui/media.stylex.ts', 'utf8');
assert.match(mediaSource, /stylex\.defineConsts\(\{/);
const mediaConstants = Object.fromEntries([...mediaSource.matchAll(/\b(\w+):\s*'(@media [^']+)'/g)].map(([, name, value]) => [name, value]));
const manifest = JSON.parse(readFileSync('node_modules/@moabualruz/rice-ui-web/src/manifest/components.json', 'utf8'));
const documentedMedia = manifest.components.find((entry) => entry.name === 'Styles').mediaQueries;
assert.deepEqual(mediaConstants, documentedMedia, 'published media constants drifted from the manifest');
assert.equal(Object.keys(mediaConstants).length, 5, 'consumer must exercise every documented media constant');
for (const query of Object.values(documentedMedia)) {
  const canonical = transformCss({ filename: 'media-parity.css', code: Buffer.from(`${query}{.media-proof{padding:0}}`), minify: true })
    .code.toString()
    .split('{')[0];
  assert.ok(allCss.replace(/\s+/g, '').includes(canonical.replace(/\s+/g, '')), `${query}: missing compiled media query`);
}
assert.doesNotMatch(allCss, /(?:@media\s*)?var\(--[^}]+\)\s*\{/, 'a CSS variable became an invalid at-rule selector');
for (const [name, version] of [
  ['@stylexjs/unplugin', '0.19.1'],
  ['@babel/core', '7.29.7'],
  ['lightningcss', '1.33.0'],
])
  assert.equal(JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8')).version, version);
console.log('web fixture: published media.stylex compile-time constants match manifest; StyleX 0.19.1, Babel 7.29.7, LightningCSS 1.33.0; valid media selectors');
console.log(`web fixture: built; css ${css.join(', ')}; fonts ${fonts.join(', ')}`);

const port = previewPort(process.pid);
const preview = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' });
try {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/`)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const font = await fetch(`http://127.0.0.1:${port}/assets/${fonts[0]}`);
  assert.equal(font.status, 200, 'the font is not served');
  const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const problems = [];
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator('[aria-label="Published media query consumer"]').waitFor({ state: 'attached' });
  for (const [width, padding, marginTop, marginBottom, borderRadius] of [
    [1600, '16px', '2px', '4px', '6px'],
    [1200, '16px', '3px', '4px', '6px'],
    [1000, '16px', '3px', '5px', '6px'],
    [800, '8px', '3px', '5px', '6px'],
    [390, '8px', '3px', '5px', '7px'],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    const observed = await page.locator('[aria-label="Published media query consumer"]').evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        padding: style.padding,
        marginTop: style.marginTop,
        marginBottom: style.marginBottom,
        borderRadius: style.borderRadius,
        opacity: style.opacity,
        hover: matchMedia('(hover: hover)').matches,
      };
    });
    assert.deepEqual(
      observed,
      { padding, marginTop, marginBottom, borderRadius, opacity: observed.hover ? '1' : '0.99', hover: observed.hover },
      `width ${width}: published media query did not take effect`,
    );
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  let renders = 0;
  for (const theme of ['observatory', 'atelier', 'terminal']) {
    for (const mode of ['dark', 'light']) {
      await page.goto(`http://127.0.0.1:${port}/`);
      await page.evaluate(
        ([t, m]) => {
          document.documentElement.dataset.theme = t;
          document.documentElement.dataset.mode = m;
        },
        [theme, mode],
      );
      await page.waitForSelector('[role="alertdialog"], [role="dialog"]');
      await page.waitForLoadState('networkidle');
      assert.ok(await page.getByRole('button', { name: 'Save changes' }).count(), 'the button did not render');
      assert.ok((await page.getByRole('grid').count()) + (await page.getByRole('table').count()) > 0, 'the table did not render');
      await page.addScriptTag({ content: axeSource });
      const result = await page.evaluate(async () =>
        (await window.axe.run(document, { rules: { 'landmark-one-main': { enabled: false }, region: { enabled: false } } })).violations.map(
          (v) => `${v.id} [${v.impact}] ${v.nodes.length}`,
        ),
      );
      renders++;
      for (const v of result) problems.push(`${theme} ${mode}: ${v}`);
    }
  }
  await browser.close();
  assert.deepEqual(problems, [], `axe found violations:\n${problems.join('\n')}`);
  console.log(`web fixture: ${renders} renders (3 themes x 2 modes) with axe-core ${JSON.parse(readFileSync('node_modules/axe-core/package.json', 'utf8')).version}, 0 violations`);
} finally {
  preview.kill('SIGTERM');
}
