import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const ENGINES = ['chromium', 'firefox', 'webkit'];

export function catalogShards(output, total, engine) {
  if (!ENGINES.includes(engine)) throw new Error('invalid-engine');
  if (!Number.isInteger(total) || total < 1) throw new Error('invalid-shard-count');
  const files = new Map();
  const prefix = `[${engine}] › `;
  const lines = output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith(prefix));
  const count = Number(output.match(/Total: (\d+) tests?/)?.[1]);
  if (!count || count !== lines.length || new Set(lines).size !== lines.length) throw new Error('invalid-native-test-list');
  for (const line of lines) {
    const file = line.split(' › ')[1].replace(/:\d+:\d+$/, '');
    if (!file.endsWith('.spec.ts')) throw new Error('invalid-native-test-file');
    if (!files.has(file)) files.set(file, []);
    files.get(file).push(line);
  }
  const shards = Array.from({ length: total }, () => []);
  for (const tests of files.values()) {
    const lightest = shards.reduce((best, shard, index) => (shard.length < shards[best].length ? index : best), 0);
    // Round-robin inside every spec, not across the contiguous all-tests list: the expensive story scans are clustered by file.
    // Each round starts one shard later: a spec repeats its story groups per width, and a heavy group must not meet itself.
    // The last, incomplete round starts at the lightest shard.
    const rounds = Math.floor(tests.length / total);
    tests.forEach((line, index) => {
      shards[(lightest + (total - 1) * rounds + index + Math.floor(index / total)) % total].push(line);
    });
  }
  return { shards, files: [...files.keys()], count };
}
// playwright.config.ts defines only the Chromium project unless PW_ENGINES selects others,
// so the planner enables the engine it was asked to enumerate.
export function plannerEnvironment(engine, base = process.env) {
  return { ...base, FORCE_COLOR: '0', PW_ENGINES: engine };
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { values } = parseArgs({ options: { engine: { type: 'string' }, shard: { type: 'string' }, out: { type: 'string' } } });
  const engine = values.engine;
  const match = /^(\d+)\/(\d+)$/.exec(values.shard ?? '');
  const current = Number(match?.[1]);
  const total = Number(match?.[2]);
  if (!engine || !ENGINES.includes(engine) || !values.out || !match || current < 1 || current > total)
    throw new Error('usage: catalog-shards.mjs --engine ENGINE --shard N/T --out PATH');
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const output = execFileSync(process.execPath, [resolve(root, 'node_modules/.bin/playwright'), 'test', '--list', `--project=${engine}`], {
    cwd: resolve(root, 'packages/web'),
    encoding: 'utf8',
    env: plannerEnvironment(engine),
    maxBuffer: 4 * 1024 * 1024,
  });
  const plan = catalogShards(output, total, engine);
  await writeFile(values.out, `${plan.shards[current - 1].join('\n')}\n`);
  console.log(
    JSON.stringify({
      engine,
      shard: `${current}/${total}`,
      tests: plan.shards[current - 1].length,
      total: plan.count,
      perFile: Object.fromEntries(plan.files.map((file) => [file, plan.shards[current - 1].filter((line) => line.split(' › ')[1].replace(/:\d+:\d+$/, '') === file).length])),
    }),
  );
}
