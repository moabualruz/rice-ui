// Which catalog stories a change can reach, and how many shards they need. The answer comes from the module graph that
// `storybook build --stats-json` writes, so it is as exact as the build. Whatever is not in that graph and not known to stay
// outside the catalog selects every story.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { posix, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const CATALOG = 'packages/web';
const BUNDLE = 'packages/web/dist/index.js';
const ENTRY = '/virtual:/@storybook/builder-vite/storybook-stories.js';
// Paths that feed neither the catalog build nor its checks. The first CI job asks the same list whether to start them.
const OUTSIDE = [
  /^(?:apps|docs|fixtures|manifest|templates|\.agent-dry|\.githooks|packages\/native|packages\/web\/manifest)\//,
  /^\.github\/workflows\/(?!ci\.yml$)/,
  /\.md$/,
  /^LICENSE$/,
  /^scripts\/.*\.test\.mjs$/,
  /^scripts\/(?:adoption|check-|competitive|manifest|pack-|portable-lock|publish-|set-version|third-party-|vendor-|versions-)[^/]*$/,
  /^packages\/[^/]+\/.*\.test\.tsx?$/,
];
// Nobody waits for main, so its full run leaves hosted runners free for pull requests.
// On pull requests, 12 shards + 8 other concurrent jobs (ci, 2 unit, 2 engines-smoke, desktop-linux-launch, pack, pack-tauri)
// keeps peak concurrency at 20 hosted slots.
const FULL_SHARDS = 12;
const MAIN_SHARDS = 6;

// An import for its effect only; `?inline` gives a string and leaves the style sheet of the catalog alone.
const STYLE_IMPORT = /^\s*import\s*['"][^'"?]+\.css['"]/m;

const fromCatalog = (name) => (name.startsWith('.') ? posix.normalize(posix.join(CATALOG, name)) : name);
const isOutside = (path) => OUTSIDE.some((pattern) => pattern.test(path));
const isDesktop = (path) => path.startsWith('apps/desktop/');

// The desktop shell embeds the catalog, so it depends on everything the catalog does.
export function jobs(changed) {
  const web = changed.some((path) => !isOutside(path));
  return { web, desktop: web || changed.some(isDesktop) };
}

// styled(path) tells whether the file loads a style sheet before or after the change. The catalog has one style sheet, so
// such a file can change stories that never import it.
export function changedStories(changed, stats, index, styled = () => false) {
  const everything = (reason) => ({ all: true, reason });
  const importers = new Map(stats.modules.map((module) => [fromCatalog(module.name), (module.reasons ?? []).map(({ moduleName }) => fromCatalog(moduleName))]));
  const entries = Object.values(index.entries).filter(({ type }) => type === 'story');
  const files = new Set(entries.map(({ importPath }) => fromCatalog(importPath)));
  if (entries.length === 0 || !importers.has(ENTRY)) return everything('the module graph holds no stories');
  for (const file of files) if (!importers.has(file)) return everything(`${file} is not in the module graph`);
  // The modules that some story loads. A changed module may only lead through these, so no lost edge hides behind a good one.
  const loads = new Map();
  for (const [name, users] of importers) for (const user of users) loads.set(user, [...(loads.get(user) ?? []), name]);
  const loaded = new Set(files);
  for (const name of loaded) for (const dependency of loads.get(name) ?? []) loaded.add(dependency);

  const selected = new Set();
  const everyone = (name) => {
    if (!loaded.has(name)) return `${name} reaches no story`;
    for (const importer of importers.get(name)) {
      if (importer === ENTRY ? !files.has(name) : !importers.has(importer) || importer.startsWith('/virtual:') || importer.endsWith('.html')) {
        // The preview and Storybook's own entries surround every story; the graph names them only as importers.
        return `${name} is part of the catalog itself, through ${importer}`;
      }
    }
    return null;
  };
  for (const path of changed) {
    // Every package but web is compiled file by file.
    const compiled = path.replace(/^(packages\/[^/]+)\/src\/(.*)\.tsx?$/, '$1/dist/$2.js');
    const reached = new Set([path, compiled].filter((name) => importers.has(name)));
    if (reached.size === 0) {
      if (isOutside(path)) continue;
      return everything(`${path} is not in the module graph`);
    }
    if (path.endsWith('.css') || styled(path)) return everything(`${path} changes the one style sheet of the catalog`);
    // A set also visits what is added while it is read.
    for (const name of reached) {
      // The editor stories import the bundle of the web package, which its source reaches without an edge in this graph.
      if (name.startsWith(`${CATALOG}/src/`)) {
        if (!importers.has(BUNDLE)) return everything(`${BUNDLE} is not in the module graph`);
        reached.add(BUNDLE);
      }
      const reason = everyone(name);
      if (reason) return everything(reason);
      if (files.has(name)) selected.add(name);
      for (const importer of importers.get(name)) if (importer !== ENTRY) reached.add(importer);
    }
  }
  return { all: false, ids: entries.filter(({ importPath }) => selected.has(fromCatalog(importPath))).map(({ id }) => id) };
}

// The specs that visit every story cost about 16 of 17 parts of the full run; the rest always runs.
export function shardCount(selection, index, pullRequest = true) {
  if (selection.all) return pullRequest ? FULL_SHARDS : MAIN_SHARDS;
  const stories = Object.values(index.entries).filter(({ type }) => type === 'story').length;
  return Math.min(FULL_SHARDS, Math.max(1, Math.ceil((selection.ids.length / stories) * FULL_SHARDS)));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { values } = parseArgs({ options: { base: { type: 'string' }, stats: { type: 'string' }, index: { type: 'string' } } });
  if (values.base === undefined || !values.stats !== !values.index) throw new Error('usage: changed-stories.mjs --base COMMIT|"" [--stats preview-stats.json --index index.json]');
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const changed = values.base ? git('diff', '--name-only', '-z', '--no-renames', values.base, 'HEAD', '--').split('\0').filter(Boolean) : null;
  const outputs = {};
  if (values.stats) {
    const index = JSON.parse(readFileSync(values.index, 'utf8'));
    let selection = { all: true, reason: 'not a pull request' };
    if (changed) {
      const styled = (path) =>
        [values.base, 'HEAD'].some((commit) => git('ls-tree', '--name-only', commit, '--', path) !== '' && git('show', `${commit}:${path}`).match(STYLE_IMPORT));
      selection = changedStories(changed, JSON.parse(readFileSync(values.stats, 'utf8')), index, styled);
    }
    const shards = shardCount(selection, index, changed !== null);
    console.log(`${selection.all ? `every story, ${selection.reason}` : `${selection.ids.length} stories`}; ${shards} shards`);
    outputs.stories = JSON.stringify(selection);
    outputs.webview = JSON.stringify(changed?.some(isDesktop) ? { all: true } : selection);
    outputs.shards = JSON.stringify(Array.from({ length: shards }, (_, shard) => shard + 1));
  } else {
    Object.assign(outputs, changed ? jobs(changed) : { web: true, desktop: true });
    console.log(`catalog jobs: ${outputs.web}, desktop jobs: ${outputs.desktop}`);
  }
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      Object.entries(outputs)
        .map(([name, value]) => `${name}=${value}\n`)
        .join(''),
    );
  }
}
