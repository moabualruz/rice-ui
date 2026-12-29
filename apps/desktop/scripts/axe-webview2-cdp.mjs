// axe-webview2-cdp.mjs: run axe-core inside the real Tauri/WebView2 window on Windows over every catalog
// story, in 3 themes x 2 modes. The caller starts the shell with
// --remote-debugging-port=<port> among its WebView2 browser arguments (windows-eval.yml sets them); this script attaches Playwright with
// chromium.connectOverCDP and navigates the shell's own window. Nothing is installed (playwright-core and axe-core
// are repo dependencies; no browser download is needed because the browser is the shell's WebView2 runtime).
//
// Environment:
//   CDP_URL   DevTools endpoint (default http://127.0.0.1:9222)
//   OUT       optional path for a JSON summary (webview2 runtime version, user agent, counts, findings)
// Exit status 0 only when no serious or critical violation was found and every story render was checked.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const cdp = process.env.CDP_URL ?? 'http://127.0.0.1:9222';
const out = process.env.OUT;
const axeSource = readFileSync(join(root, 'node_modules/axe-core/axe.min.js'), 'utf8');
const axeVersion = JSON.parse(readFileSync(join(root, 'node_modules/axe-core/package.json'), 'utf8')).version;
const playwrightVersion = JSON.parse(readFileSync(join(root, 'node_modules/playwright-core/package.json'), 'utf8')).version;
const index = JSON.parse(readFileSync(join(root, 'packages/web/storybook-static/index.json'), 'utf8'));
// The webview run covers the React Aria primitives and the docs page, where an engine difference matters; the
// Chromium run (packages/web/e2e) covers every story. A story tagged `negative` is built to fail and is skipped.
const stories = Object.values(index.entries).filter(
  (e) => e.type === 'story' && !e.tags?.includes('negative') && (e.title.startsWith('Aria/') || e.title.startsWith('Docs/Platform')),
);
const THEMES = ['observatory', 'atelier', 'terminal'];
const MODES = ['dark', 'light'];
const DISABLED = ['landmark-one-main', 'page-has-heading-one', 'region'];

console.log(`axe-core ${axeVersion}; playwright-core ${playwrightVersion}; CDP ${cdp}; ${stories.length} stories x ${THEMES.length} themes x ${MODES.length} modes`);
if (stories.length < 12) throw new Error(`expected at least 12 stories, found ${stories.length}`);

const summary = { route: 'playwright connectOverCDP', axeVersion, playwrightVersion, stories: stories.length, checked: 0, violations: [], nonBlocking: [] };
let exitCode = 0;
let browser;
try {
  browser = await chromium.connectOverCDP(cdp, { timeout: 30000 });
  summary.webview2Runtime = browser.version();
  const context = browser.contexts()[0];
  if (!context) throw new Error('the DevTools endpoint exposes no browser context');
  let page;
  for (let i = 0; i < 100 && !page; i++) {
    page = context.pages().find((p) => /^(https?:\/\/tauri\.localhost|tauri:)/.test(p.url()));
    if (!page) await new Promise((r) => setTimeout(r, 200));
  }
  if (!page)
    throw new Error(
      `no page for the shell found; pages: ${
        context
          .pages()
          .map((p) => p.url())
          .join(', ') || 'none'
      }`,
    );
  summary.startUrl = page.url();
  summary.title = await page.title();
  summary.userAgent = await page.evaluate(() => navigator.userAgent);
  console.log(`WebView2 runtime ${summary.webview2Runtime}; window title ${JSON.stringify(summary.title)}; start url ${summary.startUrl}`);
  console.log(`user agent: ${summary.userAgent}`);
  const origin = new URL(summary.startUrl).origin;

  const axeVersions = new Set();
  for (const theme of THEMES) {
    for (const mode of MODES) {
      for (const s of stories) {
        await page.goto(`${origin}/iframe.html?id=${s.id}&viewMode=story&globals=theme:${theme};mode:${mode}`);
        try {
          await page.waitForFunction(
            ([t, m]) =>
              document.body.classList.contains('sb-show-main') &&
              document.documentElement.dataset.theme === t &&
              document.documentElement.dataset.mode === m &&
              document.readyState === 'complete',
            [theme, mode],
            { timeout: 15000 },
          );
        } catch {
          summary.violations.push(`${s.id} ${theme} ${mode}: story did not reach the ready state with the requested theme and mode`);
          continue;
        }
        await page.addScriptTag({ content: axeSource });
        const result = await page.evaluate(async (disabled) => {
          const rules = Object.fromEntries(disabled.map((r) => [r, { enabled: false }]));
          // The Storybook a11y addon runs its own axe in the preview after each render; wait for it.
          for (let n = 0; ; n++) {
            try {
              const r = await window.axe.run(document, { rules });
              return { version: window.axe.version, violations: r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length })) };
            } catch (e) {
              if (String(e).includes('already running') && n < 100) {
                await new Promise((res) => setTimeout(res, 100));
                continue;
              }
              return { version: window.axe.version, violations: [{ id: 'axe-error', impact: 'critical', help: String(e), nodes: 0 }] };
            }
          }
        }, DISABLED);
        summary.checked++;
        if (result.version !== axeVersion) throw new Error(`axe-core ${result.version} ran, ${axeVersion} is installed`);
        axeVersions.add(result.version);
        for (const v of result.violations) {
          const line = `${s.id} ${theme} ${mode}: ${v.id} [${v.impact}] ${v.help} (${v.nodes})`;
          (v.impact === 'serious' || v.impact === 'critical' ? summary.violations : summary.nonBlocking).push(line);
        }
      }
    }
  }
  summary.axeVersionsThatRan = [...axeVersions];
  console.log(`checked ${summary.checked} story renders in the WebView2 window; axe version(s) that ran: ${summary.axeVersionsThatRan.join(', ')}`);
  console.log(`serious or critical violations: ${summary.violations.length}`);
  for (const v of summary.violations) console.log(`  ${v}`);
  console.log(`minor or moderate violations: ${summary.nonBlocking.length}`);
  for (const v of summary.nonBlocking) console.log(`  ${v}`);
  if (summary.violations.length > 0 || summary.checked !== stories.length * THEMES.length * MODES.length) exitCode = 1;
} catch (e) {
  summary.error = e instanceof Error ? e.message : String(e);
  console.error(`axe-webview2-cdp failed: ${summary.error}`);
  exitCode = 1;
} finally {
  if (out) writeFileSync(out, `${JSON.stringify(summary, null, 2)}\n`);
  await browser?.close().catch((e) => console.error(`disconnect: ${e.message}`));
}
process.exit(exitCode);
