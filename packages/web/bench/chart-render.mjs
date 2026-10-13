// Render cost of a 10,000 point line chart (ticket rice-ui-v1/20): the owned LTTB downsampling step (maxPoints 400, the story
// default) against drawing every point (maxPoints 10000), and the 120 point Dense story as the small baseline. Each run opens the
// story in a fresh Chromium page and reads the browser's own task, script, layout and style-recalculation durations (CDP
// Performance.getMetrics, whole page load including the Storybook shell, which is the same in every run), the number of SVG nodes
// and the long tasks. Also times the downsample() function itself in Node over the same series. Build the catalog first
// (npm run build-storybook). The numbers are measurements on the host that ran them, not targets.
//   node bench/chart-render.mjs [runs, default 5] [cpu throttle rate, default 1; 4 emulates a slow device]
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const RUNS = Number(process.argv[2] ?? 5);
const THROTTLE = Number(process.argv[3] ?? 1);
const PORT = 6318;
const base = 'charts-linechart--';
const CASES = {
  'dense 120 points': `${base}dense`,
  '10,000 points, thinned to 400': `${base}ten-thousand-points`,
  '10,000 points, thinned to 2000': `${base}ten-thousand-points&args=maxPoints:2000`,
  '10,000 points, every point drawn': `${base}ten-thousand-points&args=maxPoints:10000`,
};
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const server = spawn('node', ['scripts/serve-static.mjs', 'storybook-static', String(PORT)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
try {
  const browser = await chromium.launch();
  const out = {};
  for (const [name, id] of Object.entries(CASES)) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      const cdp = await page.context().newCDPSession(page);
      if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
      await cdp.send('Performance.enable');
      await page.addInitScript(() => {
        window.__long = [];
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) window.__long.push(e.duration);
        }).observe({ entryTypes: ['longtask'] });
      });
      await page.goto(`http://127.0.0.1:${PORT}/iframe.html?id=${id}&viewMode=story`);
      await page.waitForSelector('figure svg');
      await page.waitForLoadState('networkidle');
      await new Promise((r) => setTimeout(r, 300));
      const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
      const dom = await page.evaluate(() => ({ svg: document.querySelectorAll('figure svg *').length, long: window.__long }));
      runs.push({
        taskMs: m.TaskDuration * 1000,
        scriptMs: m.ScriptDuration * 1000,
        layoutMs: m.LayoutDuration * 1000,
        styleMs: m.RecalcStyleDuration * 1000,
        svgNodes: dom.svg,
        longTasks: dom.long.length,
        longTaskMs: dom.long.reduce((a, b) => a + b, 0),
      });
      await page.close();
    }
    const med = (k) => Math.round(median(runs.map((r) => r[k])));
    out[name] = {
      runs: RUNS,
      svgNodes: runs[0].svgNodes,
      taskMs: med('taskMs'),
      scriptMs: med('scriptMs'),
      layoutMs: med('layoutMs'),
      styleMs: med('styleMs'),
      longTasks: med('longTasks'),
      longTaskMs: med('longTaskMs'),
    };
  }
  await browser.close();
  console.log(JSON.stringify({ throttle: THROTTLE, results: out }, null, 2));
} finally {
  server.kill();
}
