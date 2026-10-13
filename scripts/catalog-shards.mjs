import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

export function catalogShards(output, total) {
  if (!Number.isInteger(total) || total < 1) throw new Error('invalid-shard-count');
  const files = new Map();
  const lines = output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^\[chromium\] › /.test(line));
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
    const first = shards.reduce((best, shard, index) => (shard.length < shards[best].length ? index : best), 0);
    // Round-robin inside every spec, not across the contiguous all-tests list: the expensive story scans are clustered by file.
    tests.forEach((line, index) => {
      shards[(first + index) % total].push(line);
    });
  }
  return { shards, files: [...files.keys()], count };
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { values } = parseArgs({ options: { shard: { type: 'string' }, out: { type: 'string' } } });
  const match = /^(\d+)\/(\d+)$/.exec(values.shard ?? '');
  const current = Number(match?.[1]);
  const total = Number(match?.[2]);
  if (!values.out || !match || current < 1 || current > total) throw new Error('usage: catalog-shards.mjs --shard N/T --out PATH');
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const output = execFileSync(process.execPath, [resolve(root, 'node_modules/.bin/playwright'), 'test', '--list', '--project=chromium'], {
    cwd: resolve(root, 'packages/web'),
    encoding: 'utf8',
    env: { ...process.env, FORCE_COLOR: '0' },
    maxBuffer: 4 * 1024 * 1024,
  });
  const plan = catalogShards(output, total);
  await writeFile(values.out, `${plan.shards[current - 1].join('\n')}\n`);
  console.log(
    JSON.stringify({
      shard: `${current}/${total}`,
      tests: plan.shards[current - 1].length,
      total: plan.count,
      perFile: Object.fromEntries(plan.files.map((file) => [file, plan.shards[current - 1].filter((line) => line.split(' › ')[1].replace(/:\d+:\d+$/, '') === file).length])),
    }),
  );
}
