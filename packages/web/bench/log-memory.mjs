// Memory and scroll cost of the LogViewer at 0, 10,000 and 100,000 lines (ticket rice-ui-v1/21). Each run opens the "Bench/Log
// lines" story in a fresh Chromium page, forces a garbage collection and reads the JavaScript heap (CDP Runtime.getHeapUsage),
// the DOM node count and the rows in the DOM; then scrolls from the top to the bottom in 300 steps and records the frame times
// and long tasks, and runs a search over all lines. Also in Node: the heap of the 100,000 line array and the time of
// searchLines over it. Build the catalog first (npm run build-storybook). The numbers are measurements on the host that ran
// them, not targets.
//   node bench/log-memory.mjs [runs, default 3]
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const RUNS = Number(process.argv[2] ?? 3);
const PORT = 6320;
const CASES = { '0 lines': 'bench-log-lines--lines-0', '10,000 lines': 'bench-log-lines--lines-10000', '100,000 lines': 'bench-log-lines--lines-100000' };
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const mb = (n) => Math.round((n / 1024 / 1024) * 10) / 10;

const server = spawn('node', ['scripts/serve-static.mjs', 'storybook-static', String(PORT)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const out = { runs: RUNS, browser: null, results: {}, node: {} };
try {
  const browser = await chromium.launch({ args: ['--js-flags=--expose-gc'] });
  out.browser = browser.version();
  for (const [name, id] of Object.entries(CASES)) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      const cdp = await page.context().newCDPSession(page);
      await page.goto(`http://127.0.0.1:${PORT}/iframe.html?id=${id}&viewMode=story`);
      await page.waitForSelector('[role=log]');
      await page.waitForLoadState('networkidle');
      await new Promise((r) => setTimeout(r, 500));
      await cdp.send('HeapProfiler.collectGarbage');
      const heap = (await cdp.send('Runtime.getHeapUsage')).usedSize;
      const dom = await page.evaluate(() => ({ nodes: document.querySelectorAll('*').length, rows: document.querySelectorAll('[role=log] [data-line]').length }));
      const scroll = await page.evaluate(async () => {
        const el = document.querySelector('[role=log]');
        const long = [];
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) long.push(e.duration);
        }).observe({ entryTypes: ['longtask'] });
        const frames = [];
        let last = performance.now();
        const max = el.scrollHeight - el.clientHeight;
        for (let s = 1; s <= 300; s++) {
          el.scrollTop = (max * s) / 300;
          await new Promise((r) => requestAnimationFrame(r));
          const now = performance.now();
          frames.push(now - last);
          last = now;
        }
        return { worst: Math.max(...frames), median: [...frames].sort((a, b) => a - b)[150], long: long.length, rows: el.querySelectorAll('[data-line]').length };
      });
      let searchMs = null;
      if (id.endsWith('lines-100000') || id.endsWith('lines-10000')) {
        const started = Date.now();
        await page.getByRole('searchbox', { name: 'Search the log' }).fill('processed item 1300');
        await page.getByText(/^1 of \d+$/).waitFor({ timeout: 30_000 });
        searchMs = Date.now() - started;
      }
      await cdp.send('HeapProfiler.collectGarbage');
      const heapAfter = (await cdp.send('Runtime.getHeapUsage')).usedSize;
      runs.push({ heap, heapAfter, nodes: dom.nodes, rows: dom.rows, worstFrame: scroll.worst, medianFrame: scroll.median, longTasks: scroll.long, searchMs });
      await page.close();
    }
    out.results[name] = {
      heapMB: mb(median(runs.map((r) => r.heap))),
      heapAfterScrollAndSearchMB: mb(median(runs.map((r) => r.heapAfter))),
      domNodes: median(runs.map((r) => r.nodes)),
      rowsInDom: runs[0].rows,
      scrollWorstFrameMs: Math.round(median(runs.map((r) => r.worstFrame))),
      scrollMedianFrameMs: Math.round(median(runs.map((r) => r.medianFrame)) * 10) / 10,
      longTasksWhileScrolling: median(runs.map((r) => r.longTasks)),
      searchToFirstMatchMs: runs[0].searchMs === null ? null : median(runs.map((r) => r.searchMs)),
    };
  }
  await browser.close();
} finally {
  server.kill();
}

// Node side: the lines as an array of strings, and a search over them.
const { searchLines, parseLogLine } = await import('../../core/dist/logs.js');
const before = process.memoryUsage().heapUsed;
const lines = Array.from({ length: 100_000 }, (_, i) =>
  i % 17 === 0 ? `\u001b[33mwarn\u001b[0m line ${i + 1}: retrying request ${i * 7}` : `line ${i + 1}: processed item ${i * 13} in ${(i % 90) + 10} ms`,
);
globalThis.gc?.();
out.node['100,000 line array, heap MB'] = mb(process.memoryUsage().heapUsed - before);
const t = [];
let hits = 0;
for (let i = 0; i < 5; i++) {
  const s = performance.now();
  hits = searchLines(lines, 'processed item 1300').length;
  t.push(performance.now() - s);
}
out.node['searchLines over 100,000 lines, median ms'] = Math.round(median(t));
out.node['searchLines hits'] = hits;
const p = [];
for (let i = 0; i < 5; i++) {
  const s = performance.now();
  for (let k = 0; k < 40; k++) parseLogLine(lines[k * 17] ?? '');
  p.push(performance.now() - s);
}
out.node['parseLogLine over 40 colored lines (one window), median ms'] = Math.round(median(p) * 100) / 100;
console.log(JSON.stringify(out, null, 2));
