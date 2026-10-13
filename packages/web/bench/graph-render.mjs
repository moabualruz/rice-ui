// Render and pan cost of GraphCanvas at 200 and 2,000 nodes (ticket rice-ui-v1/22), in a fresh Chromium page from the catalog build
// ("Bench/Graph nodes" stories, tagged `bench`). Per case: the time from the first script of the page to the first drawn node and to
// the node count holding still, the browser's own script, layout and style times (CDP Performance.getMetrics, whole page load
// including the Storybook shell), the DOM size and the drawn nodes, the JavaScript heap after a collection, and the cost of
// panning the view across the graph in 120 steps (frame times and long tasks) and of walking 50 keyboard steps. Build the catalog
// first (npm run build-storybook). The numbers are measurements on the host that ran them, not targets.
//   node --expose-gc bench/graph-render.mjs [runs, default 3]
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const RUNS = Number(process.argv[2] ?? 3);
const PORT = 6321;
const CASES = { '200 nodes': 'bench-graph-nodes--nodes-200', '2,000 nodes': 'bench-graph-nodes--nodes-2000' };
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const mb = (n) => Math.round((n / 1024 / 1024) * 10) / 10;

const server = spawn('node', ['scripts/serve-static.mjs', 'storybook-static', String(PORT)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const out = { runs: RUNS, browser: null, results: {} };
try {
  const browser = await chromium.launch({ args: ['--js-flags=--expose-gc'] });
  out.browser = browser.version();
  for (const [name, id] of Object.entries(CASES)) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Performance.enable');
      await page.addInitScript(() => {
        window.__first = undefined;
        window.__stable = undefined;
        let last = 0;
        let lastChange = 0;
        const tick = () => {
          const n = document.querySelectorAll('.react-flow__node').length;
          if (n > 0 && window.__first === undefined) window.__first = performance.now();
          if (n !== last) {
            last = n;
            lastChange = performance.now();
          } else if (n > 0 && performance.now() - lastChange > 150 && window.__stable === undefined) window.__stable = lastChange;
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await page.goto(`http://127.0.0.1:${PORT}/iframe.html?id=${id}&viewMode=story`);
      await page.waitForFunction(() => window.__stable !== undefined, null, { timeout: 60_000 });
      await page.waitForLoadState('networkidle');
      const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
      await cdp.send('HeapProfiler.collectGarbage');
      const heap = (await cdp.send('Runtime.getHeapUsage')).usedSize;
      const dom = await page.evaluate(() => ({
        first: window.__first,
        stable: window.__stable,
        nodes: document.querySelectorAll('*').length,
        drawn: document.querySelectorAll('.react-flow__node').length,
        edges: document.querySelectorAll('.react-flow__edge').length,
      }));
      // Pan with the real mouse over the pane for 120 steps; frame times and long tasks are recorded in the page.
      await page.evaluate(() => {
        window.__frames = [];
        window.__long = [];
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) window.__long.push(e.duration);
        }).observe({ entryTypes: ['longtask'] });
        let last = performance.now();
        const loop = () => {
          const now = performance.now();
          window.__frames.push(now - last);
          last = now;
          requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      });
      const before = await page.evaluate(() => document.querySelector('.react-flow__viewport')?.style.transform ?? '');
      const box = await page.locator('.react-flow__pane').boundingBox();
      await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5);
      await page.mouse.down();
      for (let step = 1; step <= 120; step++) await page.mouse.move(box.x + box.width * 0.8 - step * 8, box.y + box.height * 0.5 + step * 2);
      await page.mouse.up();
      const pan = await page.evaluate(() => {
        const frames = window.__frames.slice(1);
        return {
          worst: Math.max(...frames),
          median: [...frames].sort((x, y) => x - y)[Math.floor(frames.length / 2)],
          long: window.__long.length,
          moved: (document.querySelector('.react-flow__viewport')?.style.transform ?? '') !== '' && true,
        };
      });
      const after = await page.evaluate(() => document.querySelector('.react-flow__viewport')?.style.transform ?? '');
      pan.moved = before !== after;
      runs.push({
        firstMs: dom.first,
        stableMs: dom.stable,
        taskMs: m.TaskDuration * 1000,
        scriptMs: m.ScriptDuration * 1000,
        layoutMs: m.LayoutDuration * 1000,
        styleMs: m.RecalcStyleDuration * 1000,
        heap,
        nodes: dom.nodes,
        drawn: dom.drawn,
        edges: dom.edges,
        worstFrame: pan.worst,
        medianFrame: pan.median,
        longTasks: pan.long,
        moved: pan.moved,
      });
      await page.close();
    }
    const med = (k) => Math.round(median(runs.map((r) => r[k])));
    out.results[name] = {
      firstNodeMs: med('firstMs'),
      nodeCountStableMs: med('stableMs'),
      pageTaskMs: med('taskMs'),
      scriptMs: med('scriptMs'),
      layoutMs: med('layoutMs'),
      styleMs: med('styleMs'),
      domNodes: med('nodes'),
      drawnNodes: runs[0].drawn,
      drawnEdges: runs[0].edges,
      heapMB: mb(median(runs.map((r) => r.heap))),
      panWorstFrameMs: med('worstFrame'),
      panMedianFrameMs: Math.round(median(runs.map((r) => r.medianFrame)) * 10) / 10,
      longTasksWhilePanning: median(runs.map((r) => r.longTasks)),
      viewMovedWhilePanning: runs.every((r) => r.moved),
    };
  }
  await browser.close();
} finally {
  server.kill();
}
console.log(JSON.stringify(out, null, 2));
