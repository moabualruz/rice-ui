import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { startStub } from './stub.mjs';

for (const platform of ['ios', 'android']) {
  const directory = join('dist-mobile/_expo/static/js', platform);
  const bundles = readdirSync(directory).filter((name) => name.endsWith('.hbc'));
  assert.equal(bundles.length, 1, `${platform}: expected one production Hermes bundle`);
  assert.ok(statSync(join(directory, bundles[0])).size > 100_000);
  const text = readFileSync(join(directory, bundles[0])).toString('latin1');
  for (const needle of ['Product-owned inventory', '/api/v1/items', '/api/v1/events', 'Product items'])
    assert.ok(text.includes(needle), `${platform}: missing product seam ${needle}`);
}

const stub = await startStub();
const combinedFilter = new URLSearchParams({ filter: 'name != "Loaded from product API" AND name != "Second product item"' });
const combinedFilterResponse = await fetch(`${stub.url}/api/v1/items?${combinedFilter}`);
assert.equal(combinedFilterResponse.status, 200);
assert.deepEqual((await combinedFilterResponse.json()).items, []);
let browser;
const errors = [];
try {
  browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(stub.url);
  await page.getByText('Loaded from product API', { exact: true }).waitFor();
  await page.getByRole('status').filter({ hasText: 'Live: open' }).waitFor();
  const change = await fetch(`${stub.url}/api/v1/fixture/change`, {
    method: 'POST',
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(change.status, 204);
  await page.getByText('Updated through product SSE', { exact: true }).waitFor();
  const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
  let checked = 0;
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ['observatory', 'atelier', 'terminal']) {
      for (const mode of ['dark', 'light']) {
        await page.evaluate(
          ([name, appearance]) => {
            document.documentElement.dataset.theme = name;
            document.documentElement.dataset.mode = appearance;
          },
          [theme, mode],
        );
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.addScriptTag({ content: axe });
        const violations = await page.evaluate(async () =>
          (await window.axe.run(document)).violations.map(
            (violation) => `${violation.id} (${violation.impact}): ${violation.nodes.map((node) => `${node.target.join(' ')} ${node.html}`).join(', ')}`,
          ),
        );
        assert.deepEqual(violations, [], `${width} ${theme}/${mode}: axe violations`);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${width}: product page overflows`);
        checked++;
      }
    }
  }
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Skip to content');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'MAIN');
  assert.deepEqual(errors, [], 'product app had browser errors');
  console.log(
    `adoption: generated paths, typed GET, shell, table and real SSE refresh PASS; axe ${checked} theme/mode/width renders, 0 violations; native bundles only, Maestro not run`,
  );
} finally {
  await browser?.close();
  await stub.close();
}
