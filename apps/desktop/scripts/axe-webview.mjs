// axe-webview.mjs: run axe-core inside the real Tauri/WebKitGTK webview over every catalog story, in
// 3 themes x 2 modes, through a W3C WebDriver endpoint. The endpoint is either tauri-driver or WebKitWebDriver
// itself (same protocol; only the capabilities differ). No dependency beyond Node 24 and the repo's axe-core.
//
// Environment:
//   DRIVER_URL   WebDriver base URL (default http://127.0.0.1:4444)
//   DRIVER_KIND  tauri-driver | webkit (default tauri-driver): selects the capabilities payload
//   BIN          application binary (default apps/desktop/src-tauri/target/release/rice-ui-desktop)
// Exit status 0 only when no serious or critical violation was found and every story rendered.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectedStories } from '../../../packages/web/e2e/selection.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const driver = process.env.DRIVER_URL ?? 'http://127.0.0.1:4444';
const kind = process.env.DRIVER_KIND ?? 'tauri-driver';
const bin = process.env.BIN ?? join(root, 'apps/desktop/src-tauri/target/release/rice-ui-desktop');
const axeSource = readFileSync(join(root, 'node_modules/axe-core/axe.min.js'), 'utf8');
const axeVersion = JSON.parse(readFileSync(join(root, 'node_modules/axe-core/package.json'), 'utf8')).version;
const index = JSON.parse(readFileSync(join(root, 'packages/web/storybook-static/index.json'), 'utf8'));
// The webview run covers the React Aria primitives and the docs page, where an engine difference matters; the
// Chromium run (packages/web/e2e) covers every story. A story tagged `negative` is built to fail and is skipped.
const stories = Object.values(index.entries).filter(
  (e) => e.type === 'story' && !e.tags?.includes('negative') && (e.title.startsWith('Aria/') || e.title.startsWith('Docs/Platform')),
);
const THEMES = ['terminal', 'atelier', 'observatory'];
const MODES = ['light', 'dark'];
const DISABLED = ['landmark-one-main', 'page-has-heading-one', 'region'];

async function call(method, path, body) {
  const res = await fetch(`${driver}${path}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`${method} ${path} -> HTTP ${res.status} non-JSON: ${text.slice(0, 300)}`);
  }
  if (!res.ok) throw new Error(`${method} ${path} -> HTTP ${res.status}: ${JSON.stringify(json.value ?? json).slice(0, 400)}`);
  return json.value;
}

const capabilities =
  kind === 'tauri-driver'
    ? { alwaysMatch: { 'tauri:options': { application: bin } } }
    : { alwaysMatch: { browserName: 'wry', 'webkitgtk:browserOptions': { binary: bin, args: [] } } };

console.log(`axe-core ${axeVersion}; driver ${kind} at ${driver}; ${stories.length} stories x ${THEMES.length} themes x ${MODES.length} modes`);
if (stories.length < 12) throw new Error(`expected at least 12 stories, found ${stories.length}`);
// One story stays in every run, so the webview itself is always checked.
const selected = selectedStories(Object.keys(index.entries));
const chosen = stories.filter((s, i) => i === 0 || selected.has(s.id));
console.log(`${chosen.length} of them selected`);

const session = (await call('POST', '/session', { capabilities })).sessionId;
const base = `/session/${session}`;
let exitCode = 0;
try {
  const ua = await call('POST', `${base}/execute/sync`, { script: 'return navigator.userAgent', args: [] });
  const title = await call('GET', `${base}/title`);
  const startUrl = await call('GET', `${base}/url`);
  console.log(`webview user agent: ${ua}`);
  console.log(`window document title: ${JSON.stringify(title)}; start url: ${startUrl}`);
  const origin = new URL(startUrl).origin;
  // WebKitGTK reports the custom scheme origin as "null" for some schemes; fall back to tauri://localhost.
  const prefix = origin && origin !== 'null' ? origin : 'tauri://localhost';

  let checked = 0;
  const axeVersions = new Set();
  const violations = [];
  const nonBlocking = [];
  // Themes and modes are attributes on <html> and no component reads them, so one load per story is checked in all six looks.
  // The first look has to come from the page itself and is not the preview's default, so a preview that ignores its globals fails.
  for (const s of chosen) {
    await call('POST', `${base}/url`, { url: `${prefix}/iframe.html?id=${s.id}&viewMode=story&globals=theme:${THEMES[0]};mode:${MODES[0]}` });
    for (const theme of THEMES) {
      for (const mode of MODES) {
        let ready = false;
        for (let i = 0; i < 100 && !ready; i++) {
          ready = await call('POST', `${base}/execute/sync`, {
            script:
              "const root = document.documentElement; if (arguments[3] && root.dataset.storyRendered === arguments[0]) { root.dataset.theme = arguments[1]; root.dataset.mode = arguments[2]; } return document.body.classList.contains('sb-show-main') && document.documentElement.dataset.storyRendered === arguments[0] && document.documentElement.dataset.theme === arguments[1] && document.documentElement.dataset.mode === arguments[2] && document.readyState === 'complete' && document.fonts.status === 'loaded' && !document.getAnimations().some(a => (a.playState === 'running' || a.pending) && Number.isFinite(a.effect.getComputedTiming().endTime))",
            args: [s.id, theme, mode, theme !== THEMES[0] || mode !== MODES[0]],
          });
          if (!ready) await new Promise((r) => setTimeout(r, 100));
        }
        if (!ready) {
          violations.push(`${s.id} ${theme} ${mode}: story did not finish rendering with loaded fonts and settled finite motion in the requested theme and mode`);
          continue;
        }
        await call('POST', `${base}/execute/sync`, { script: axeSource, args: [] });
        const result = await call('POST', `${base}/execute/async`, {
          script: `const done = arguments[arguments.length - 1];
            const off = Object.fromEntries(arguments[0].map((r) => [r, { enabled: false }]));
            // The Storybook a11y addon runs its own axe in the preview after each render; wait for it, as the Playwright spec does.
            const fail = (n, e) => (String(e).includes('already running') && n < 100 ? setTimeout(() => attempt(n + 1), 100) : done({ version: window.axe.version, violations: [{ id: 'axe-error', impact: 'critical', help: String(e), nodes: 0 }] }));
            const attempt = (n) => {
              try {
                window.axe.run(document, { rules: off })
                  .then((r) => done({ version: window.axe.version, violations: r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length })) }))
                  .catch((e) => fail(n, e));
              } catch (e) {
                fail(n, e);
              }
            };
            attempt(0);`,
          args: [DISABLED],
        });
        checked++;
        if (result.version !== axeVersion) throw new Error(`axe-core ${result.version} ran, ${axeVersion} is installed`);
        axeVersions.add(result.version);
        for (const v of result.violations) {
          const line = `${s.id} ${theme} ${mode}: ${v.id} [${v.impact}] ${v.help} (${v.nodes})`;
          (v.impact === 'serious' || v.impact === 'critical' ? violations : nonBlocking).push(line);
        }
      }
    }
  }
  console.log(`checked ${checked} story renders in the webview; axe version(s) that ran: ${[...axeVersions].join(', ')}`);
  console.log(`serious or critical violations: ${violations.length}`);
  for (const v of violations) console.log(`  ${v}`);
  console.log(`minor or moderate violations: ${nonBlocking.length}`);
  for (const v of nonBlocking) console.log(`  ${v}`);
  if (violations.length > 0 || checked !== chosen.length * THEMES.length * MODES.length) exitCode = 1;
} catch (e) {
  console.error(`axe-webview failed: ${e instanceof Error ? e.message : String(e)}`);
  exitCode = 1;
} finally {
  await call('DELETE', base).catch((e) => console.error(`session delete: ${e.message}`));
}
process.exit(exitCode);
