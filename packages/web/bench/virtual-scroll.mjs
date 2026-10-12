// Scroll cost of the two ways to window 10,000 table rows (ticket rice-ui-v1/18): React Aria Components' Virtualizer (the
// DataTable "Virtualized" story) against @tanstack/react-virtual 3.14.15 (the bench-only "TanStackVirtualGrid" story).
// Each run opens the story in Chromium, scrolls the grid top to bottom in 400 animation frames of 100 css px each, and
// records the frame times (requestAnimationFrame deltas), the long tasks (over 50 ms) and the number of rendered rows.
// Build the catalog first (npm run build-storybook). The numbers are measurements on the host that ran them, not targets.
//   STORIES='{"label":"story-id"}' replaces the two stories.
//   node bench/virtual-scroll.mjs [runs] [cpu throttle rate, default 1; 4 emulates a slow device]
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const RUNS = Number(process.argv[2] ?? 5);
const THROTTLE = Number(process.argv[3] ?? 1);
const PORT = 6317;
const STORIES = process.env.STORIES
  ? JSON.parse(process.env.STORIES)
  : {
      'React Aria Virtualizer': 'aria-datatable--virtualized',
      'TanStack Virtual 3.14.15': 'bench-tanstackvirtualgrid--ten-thousand-rows',
    };

const server = spawn('node', ['scripts/serve-static.mjs', 'storybook-static', String(PORT)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const p95 = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)];

try {
  const browser = await chromium.launch();
  const out = {};
  for (const [name, id] of Object.entries(STORIES)) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      if (THROTTLE > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
      await page.goto(`http://127.0.0.1:${PORT}/iframe.html?id=${id}&viewMode=story`);
      await page.waitForSelector('[role=grid]');
      await page.waitForLoadState('networkidle');
      const result = await page.evaluate(async () => {
        const grid = document.querySelector('[role=grid]');
        let scroller = grid;
        while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 50 && ['auto', 'scroll'].includes(getComputedStyle(scroller).overflowY)))
          scroller = scroller.parentElement;
        if (!scroller) throw new Error('no scroller');
        const longTasks = [];
        const observer = new PerformanceObserver((list) => {
          for (const e of list.getEntries()) longTasks.push(e.duration);
        });
        observer.observe({ entryTypes: ['longtask'] });
        const frames = [];
        let last = performance.now();
        const total = scroller.scrollHeight - scroller.clientHeight;
        const step = total / 400;
        await new Promise((resolve) => {
          let n = 0;
          const tick = (now) => {
            frames.push(now - last);
            last = now;
            scroller.scrollTop = Math.min(total, scroller.scrollTop + step);
            if (++n < 400) requestAnimationFrame(tick);
            else resolve();
          };
          requestAnimationFrame(tick);
        });
        observer.disconnect();
        await new Promise((r) => setTimeout(r, 200));
        return {
          frames,
          longTasks,
          rendered: grid.querySelectorAll('[role=row]').length,
          rowcount: grid.getAttribute('aria-rowcount'),
          lastRow: [...grid.querySelectorAll('[role=rowheader]')].at(-1)?.textContent ?? null,
          total,
        };
      });
      runs.push({
        median: median(result.frames),
        p95: p95(result.frames),
        over33: result.frames.filter((f) => f > 33.4).length,
        longTasks: result.longTasks.length,
        longTaskMs: Math.round(result.longTasks.reduce((a, b) => a + b, 0)),
        rendered: result.rendered,
        rowcount: result.rowcount,
        lastRow: result.lastRow,
      });
      await page.close();
    }
    out[name] = {
      runs: RUNS,
      frameMedianMs: Number(median(runs.map((r) => r.median)).toFixed(2)),
      frameP95Ms: Number(median(runs.map((r) => r.p95)).toFixed(2)),
      framesOver33ms: median(runs.map((r) => r.over33)),
      longTasks: median(runs.map((r) => r.longTasks)),
      longTaskMs: median(runs.map((r) => r.longTaskMs)),
      renderedRowsAtEnd: runs[0].rendered,
      ariaRowcount: runs[0].rowcount,
      lastRowReached: runs[0].lastRow,
    };
  }
  await browser.close();
  console.log(JSON.stringify({ cpuThrottle: THROTTLE, date: new Date().toISOString(), result: out }, null, 2));
} finally {
  server.kill();
}
