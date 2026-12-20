// Which catalog stories a change can reach, and how many shards they need. The answer comes from the module graph that
// `storybook build --stats-json` writes, so it is as exact as the build. Whatever is not in that graph and not known to stay
// outside the catalog selects every story.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { posix, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const CATALOG = 'packages/web';
const ENTRY = '/virtual:/@storybook/builder-vite/storybook-stories.js';
const OUTSIDE = [
  /^(?:apps|docs|fixtures|manifest|templates|\.agent-dry|\.githooks|packages\/native|packages\/web\/manifest)\//,
  /^\.github\/workflows\/(?!ci\.yml$)/,
  /\.md$/,
  /^LICENSE$/,
  /^scripts\/.*\.test\.mjs$/,
  /^packages\/[^/]+\/.*\.test\.tsx?$/,
];
// Nobody waits for main, so its full run leaves hosted runners free for pull requests.
const FULL_SHARDS = 16;
const MAIN_SHARDS = 6;

const fromCatalog = (name) => (name.startsWith('.') ? posix.normalize(posix.join(CATALOG, name)) : name);

export function changedStories(changed, stats, index) {
  const everything = (reason) => ({ all: true, reason });
  const importers = new Map(stats.modules.map((module) => [fromCatalog(module.name), (module.reasons ?? []).map(({ moduleName }) => fromCatalog(moduleName))]));
  const entries = Object.values(index.entries).filter(({ type }) => type === 'story');
  const files = new Set(entries.map(({ importPath }) => fromCatalog(importPath)));
  if (entries.length === 0 || !importers.has(ENTRY)) return everything('the module graph holds no stories');
  for (const file of files) if (!importers.has(file)) return everything(`${file} is not in the module graph`);

  const reached = new Set();
  const queue = [];
  for (const path of changed) {
    // Every package but web is compiled file by file; web is bundled, and the editor stories import that bundle.
    const compiled = path.replace(/^(packages\/[^/]+)\/src\/(.*)\.tsx?$/, '$1/dist/$2.js');
    const found = new Set([path, compiled].filter((name) => importers.has(name)));
    if (found.size === 0) {
      if (OUTSIDE.some((pattern) => pattern.test(path))) continue;
      return everything(`${path} is not in the module graph`);
    }
    if (path.startsWith(`${CATALOG}/src/`)) for (const name of importers.keys()) if (name.startsWith(`${CATALOG}/dist/`)) found.add(name);
    queue.push(...found);
  }
  while (queue.length > 0) {
    const name = queue.pop();
    if (reached.has(name)) continue;
    reached.add(name);
    for (const importer of importers.get(name) ?? []) {
      if (importer === ENTRY) {
        if (!files.has(name)) return everything(`${name} is loaded like a story but has none`);
      } else if (importer.startsWith('/virtual:') || importer.endsWith('.html')) {
        return everything(`${name} is part of the catalog itself`);
      } else queue.push(importer);
    }
  }
  return { all: false, ids: entries.filter(({ importPath }) => reached.has(fromCatalog(importPath))).map(({ id }) => id) };
}

// The specs that visit every story cost about 16 of 17 parts of the full run; the rest always runs.
export function shardCount(selection, index, pullRequest = true) {
  if (selection.all) return pullRequest ? FULL_SHARDS : MAIN_SHARDS;
  const stories = Object.values(index.entries).filter(({ type }) => type === 'story').length;
  return Math.min(FULL_SHARDS, Math.max(1, Math.ceil((selection.ids.length / stories) * FULL_SHARDS)));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { values } = parseArgs({ options: { base: { type: 'string' }, stats: { type: 'string' }, index: { type: 'string' } } });
  if (values.base === undefined || !values.stats || !values.index) throw new Error('usage: changed-stories.mjs --base COMMIT|"" --stats preview-stats.json --index index.json');
  const index = JSON.parse(readFileSync(values.index, 'utf8'));
  let selection = { all: true, reason: 'not a pull request' };
  if (values.base) {
    const changed = execFileSync('git', ['diff', '--name-only', '-z', '--no-renames', values.base, 'HEAD', '--'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    selection = changedStories(changed.split('\0').filter(Boolean), JSON.parse(readFileSync(values.stats, 'utf8')), index);
  }
  const shards = shardCount(selection, index, Boolean(values.base));
  console.log(`${selection.all ? `every story, ${selection.reason}` : `${selection.ids.length} stories`}; ${shards} shards`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `stories=${JSON.stringify(selection)}\nshards=${JSON.stringify(Array.from({ length: shards }, (_, shard) => shard + 1))}\n`);
  }
}
