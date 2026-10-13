// The diff viewer comparison (ticket rice-ui-v1/21): a 5,000 line change drawn by the owned renderer (Diff over `diff` 9.0.0),
// by @codemirror/merge 6.12.2 with @codemirror/view 6.43.14 (read-only unified merge view) and by @pierre/diffs 1.5.2, each in a
// fresh Chromium page from the catalog build ("Bench/Diff candidates" stories). Per candidate and run: the time from the first
// render call to two animation frames after the library said it was done, the browser's own script, layout and style times
// (CDP Performance.getMetrics, whole page load), the DOM size including open shadow roots, long tasks, axe-core violations on
// the page in the light scheme, the number of tab stops, and how a screen reader's tree (the Playwright ARIA snapshot) tells an
// added line from a removed one. Also in Node: parse time of `diff` against `parse-diff` 0.12.0 and the highlight time of shiki
// 4.5.0 (JavaScript regex engine) over the same lines, and the minified and gzipped size of each library's browser bundle.
// Build the catalog first (npm run build-storybook). The numbers are measurements on the host that ran them, not targets.
//   node bench/diff-compare.mjs [runs, default 5]
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import { rolldown } from 'rolldown';

const RUNS = Number(process.argv[2] ?? 5);
const PORT = 6319;
const require = createRequire(import.meta.url);
const CASES = {
  'owned renderer (Diff over diff 9.0.0)': 'bench-diff-candidates--owned-renderer-5000',
  '@codemirror/merge 6.12.2 + view 6.43.14': 'bench-diff-candidates--code-mirror-merge-5000',
  '@pierre/diffs 1.5.2': 'bench-diff-candidates--pierre-diffs-5000',
};
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const server = spawn('node', ['scripts/serve-static.mjs', 'storybook-static', String(PORT)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const out = { runs: RUNS, browser: null, candidates: {}, node: {}, bundles: {} };
try {
  const browser = await chromium.launch();
  out.browser = browser.version();
  for (const [name, id] of Object.entries(CASES)) {
    const runs = [];
    let keyboard;
    let readerTree;
    let axeResult;
    for (let i = 0; i < RUNS; i++) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light' });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Performance.enable');
      await page.addInitScript(() => {
        window.__long = [];
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) window.__long.push(e.duration);
        }).observe({ entryTypes: ['longtask'] });
      });
      await page.goto(`http://127.0.0.1:${PORT}/iframe.html?id=${id}&viewMode=story&globals=theme:observatory;mode:light`);
      await page.waitForFunction(() => window.__benchReady !== undefined, null, { timeout: 60_000 });
      await page.waitForLoadState('networkidle');
      await new Promise((r) => setTimeout(r, 300));
      const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
      const dom = await page.evaluate(() => {
        const count = (root) => {
          let n = 0;
          for (const el of root.querySelectorAll('*')) {
            n++;
            if (el.shadowRoot) n += count(el.shadowRoot);
          }
          return n;
        };
        return { renderMs: window.__benchReady - window.__benchStart, nodes: count(document), long: window.__long };
      });
      runs.push({
        renderMs: dom.renderMs,
        taskMs: m.TaskDuration * 1000,
        scriptMs: m.ScriptDuration * 1000,
        layoutMs: m.LayoutDuration * 1000,
        styleMs: m.RecalcStyleDuration * 1000,
        nodes: dom.nodes,
        longTasks: dom.long.length,
        longTaskMs: dom.long.reduce((a, b) => a + b, 0),
      });
      if (i === 0) {
        await page.evaluate(axeSource);
        axeResult = await page.evaluate(async () => {
          const r = await window.axe.run(document, { resultTypes: ['violations'] });
          return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
        });
        const tabs = [];
        for (let k = 0; k < 6; k++) {
          await page.keyboard.press('Tab');
          tabs.push(
            await page.evaluate(() => {
              let a = document.activeElement;
              let desc = a?.tagName?.toLowerCase() ?? 'none';
              while (a?.shadowRoot?.activeElement) {
                a = a.shadowRoot.activeElement;
                desc += ` > ${a.tagName.toLowerCase()}`;
              }
              return desc;
            }),
          );
        }
        keyboard = tabs;
        const host = page.locator('[role=grid], .cm-editor, diffs-container').first();
        const snapshot = await host.ariaSnapshot().catch((e) => `error: ${e.message}`);
        const lines = snapshot.split('\n');
        readerTree = {
          snapshotLines: lines.length,
          wordsForAddedOrRemoved: lines.filter((l) => /\b(added|removed|deleted|inserted|addition|deletion)\b/i.test(l)).length,
          sample: lines.slice(0, 12).map((l) => l.slice(0, 110)),
        };
      }
      await context.close();
    }
    const med = (k) => Math.round(median(runs.map((r) => r[k])));
    out.candidates[name] = {
      renderMs: med('renderMs'),
      taskMs: med('taskMs'),
      scriptMs: med('scriptMs'),
      layoutMs: med('layoutMs'),
      styleMs: med('styleMs'),
      domNodes: med('nodes'),
      longTasks: med('longTasks'),
      longTaskMs: med('longTaskMs'),
      axeViolations: axeResult,
      tabStops: keyboard,
      readerTree,
    };
  }
  await browser.close();
} finally {
  server.kill();
}

// Node side: parse time, shiki time, bundle sizes.
const { before, after } = (() => {
  const b = Array.from({ length: 5000 }, (_, i) => `const value${i} = compute(${i}); // step ${i}`);
  const a = b.map((l, i) => (i % 9 === 0 ? l.replace('compute', 'recompute') : l));
  return { before: b.join('\n'), after: a.join('\n') };
})();
const { structuredPatch, formatPatch, parsePatch } = await import('diff');
const parseDiff = (await import('parse-diff')).default;
const time = (fn, n = 5) => {
  const t = [];
  let result;
  for (let i = 0; i < n; i++) {
    const s = performance.now();
    result = fn();
    t.push(performance.now() - s);
  }
  return { ms: Math.round(median(t) * 10) / 10, result };
};
const created = time(() => formatPatch(structuredPatch('a.ts', 'a.ts', before, after, '', '', { context: 3 })));
const patch = created.result;
out.node.patchBytes = patch.length;
out.node['diff 9.0.0 structuredPatch + formatPatch (before and after to patch text), median ms'] = created.ms;
out.node['diff 9.0.0 parsePatch (patch text to hunks), median ms'] = time(() => parsePatch(patch)).ms;
out.node['parse-diff 0.12.0 (patch text to hunks), median ms'] = time(() => parseDiff(patch)).ms;
try {
  const { createHighlighterCore } = await import('shiki/core');
  const { createJavaScriptRegexEngine } = await import('shiki/engine/javascript');
  const started = performance.now();
  const highlighter = await createHighlighterCore({
    themes: [import('shiki/themes/github-light.mjs')],
    langs: [import('shiki/langs/typescript.mjs')],
    engine: createJavaScriptRegexEngine(),
  });
  out.node['shiki 4.5.0 core + JS engine + typescript + one theme, load ms'] = Math.round(performance.now() - started);
  const run = time(() => highlighter.codeToTokensBase(after, { lang: 'typescript', theme: 'github-light' }), 3);
  out.node['shiki 4.5.0 codeToTokensBase over the 5,000 new lines, median ms'] = run.ms;
} catch (error) {
  out.node.shikiError = String(error);
}

const ENTRIES = {
  'diff 9.0.0 (structuredPatch, parsePatch)': ["export { structuredPatch, parsePatch } from 'diff';"],
  'parse-diff 0.12.0': ["export { default } from 'parse-diff';"],
  '@codemirror/merge + view + state (unifiedMergeView)': [
    "export { unifiedMergeView } from '@codemirror/merge';",
    "export { EditorView } from '@codemirror/view';",
    "export { EditorState } from '@codemirror/state';",
  ],
  '@pierre/diffs (FileDiff)': ["export { FileDiff } from '@pierre/diffs';"],
  'shiki core + JS engine + typescript + one theme': [
    "export { createHighlighterCore } from 'shiki/core';",
    "export { createJavaScriptRegexEngine } from 'shiki/engine/javascript';",
    "export { default as ts } from 'shiki/langs/typescript.mjs';",
    "export { default as theme } from 'shiki/themes/github-light.mjs';",
  ],
};
const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
const { join } = await import('node:path');
const dir = mkdtempSync(join(process.cwd(), 'bench', '.tmp-'));
try {
  let n = 0;
  for (const [name, lines] of Object.entries(ENTRIES)) {
    const entry = join(dir, `${n++}.mjs`);
    writeFileSync(entry, `${lines.join('\n')}\n`);
    try {
      const bundle = await rolldown({ input: entry, cwd: process.cwd(), platform: 'browser', logLevel: 'silent' });
      const { output } = await bundle.generate({ format: 'esm', minify: true });
      const chunks = output.filter((o) => o.type === 'chunk');
      const code = chunks.map((c) => c.code).join('\n');
      out.bundles[name] = { chunks: chunks.length, minified: Buffer.byteLength(code), gzip: gzipSync(code).length };
    } catch (error) {
      out.bundles[name] = { error: String(error).slice(0, 160) };
    }
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(JSON.stringify(out, null, 2));
