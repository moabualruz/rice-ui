// Time of the owned downsample() step (LTTB) on a series of 10,000 and 100,000 points, in Node (ticket rice-ui-v1/20).
//   node bench/downsample.mjs   (build @moabualruz/rice-ui-core first, or run through tsx; this imports the built file)
import { downsample } from '@moabualruz/rice-ui-core/charts';

const series = (n) => Array.from({ length: n }, (_, i) => 50 + Math.round(Math.sin(i / 40) * 30 + (i === 4000 ? 90 : 0)));
for (const [n, max] of [
  [10_000, 400],
  [10_000, 2000],
  [100_000, 400],
]) {
  const v = series(n);
  for (let w = 0; w < 20; w++) downsample(v, max);
  const t = [];
  for (let r = 0; r < 200; r++) {
    const s = performance.now();
    downsample(v, max);
    t.push(performance.now() - s);
  }
  t.sort((a, b) => a - b);
  console.log(`${n} points to ${max}: median ${t[100].toFixed(3)} ms, p95 ${t[190].toFixed(3)} ms`);
}
