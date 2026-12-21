import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fewestStops, selectedStories } from '../packages/web/e2e/selection.ts';
import { changedStories, jobs, shardCount } from './changed-stories.mjs';

const ENTRY = '/virtual:/@storybook/builder-vite/storybook-stories.js';
const module = (name, ...importers) => ({ name, reasons: importers.map((moduleName) => ({ moduleName })) });
const index = {
  entries: Object.fromEntries(
    [
      ['button--one', './src/ui/Button.stories.tsx'],
      ['button--two', './src/ui/Button.stories.tsx'],
      ['diff--one', './src/viewers/Diff.stories.tsx'],
      ['flow--one', '../editors/src/web/Flow.stories.tsx'],
    ].map(([id, importPath]) => [id, { type: 'story', id, importPath }]),
  ),
};
const stats = {
  modules: [
    module(ENTRY, './iframe.html'),
    module('./src/ui/Button.stories.tsx', ENTRY),
    module('./src/viewers/Diff.stories.tsx', ENTRY),
    module('./../editors/src/web/Flow.stories.tsx', ENTRY),
    module('./src/ui/Button.tsx', './src/ui/Button.stories.tsx', './src/ui/cycle.tsx'),
    module('./src/ui/cycle.tsx', './src/ui/Button.tsx'),
    module('./src/viewers/Diff.tsx', './src/viewers/Diff.stories.tsx'),
    module('./../core/dist/toast.js', './src/viewers/Diff.tsx'),
    module('./dist/index.js', './../editors/src/web/Flow.stories.tsx'),
    module('./src/theme.ts', '/virtual:/@storybook/builder-vite/vite-app.js'),
    // Storybook names the preview only as an importer.
    module('./../tokens/src/themes.css', './.storybook/preview.tsx'),
    module('./src/ui/Icon.tsx', './src/ui/Button.tsx', './.storybook/preview.tsx'),
    module('./../tokens/dist/tones.js', './src/ui/Button.tsx'),
    module('./src/loop-a.ts', './src/loop-b.ts'),
    module('./src/loop-b.ts', './src/loop-a.ts'),
    { name: './src/alone.ts' },
    module('./node_modules/flow/base.css', './src/viewers/Diff.tsx'),
  ],
};
const ids = (...changed) => changedStories(changed, stats, index).ids;

test('a change selects the stories that import it, through compiled packages and the web bundle', () => {
  assert.deepEqual(ids('packages/web/src/viewers/Diff.tsx'), ['diff--one', 'flow--one']);
  assert.deepEqual(ids('packages/web/src/ui/Button.tsx'), ['button--one', 'button--two', 'flow--one']);
  assert.deepEqual(ids('packages/core/src/toast.ts'), ['diff--one', 'flow--one']);
  assert.deepEqual(ids('packages/tokens/src/tones.ts'), ['button--one', 'button--two', 'flow--one']);
  assert.deepEqual(ids('packages/editors/src/web/Flow.stories.tsx'), ['flow--one']);
  assert.deepEqual(ids('docs/a.md', 'packages/web/src/ui/Button.test.tsx', 'manifest/components/Button.json', '.github/workflows/other.yml'), []);
});

test('whatever the module graph cannot place selects every story', () => {
  for (const path of [
    'package-lock.json',
    'packages/web/package.json',
    'packages/web/.storybook/preview.tsx',
    'packages/web/e2e/catalog.ts',
    'packages/web/src/removed.tsx',
    'packages/web/src/theme.ts',
    'packages/tokens/src/themes.css',
    'packages/web/src/ui/Icon.tsx',
    'packages/web/src/loop-a.ts',
    'packages/web/src/alone.ts',
    'tsconfig.base.json',
    '.node-version',
    'scripts/test-timeouts.ts',
    'packages/core/src/types.ts',
    'scripts/changed-stories.mjs',
    '.github/workflows/ci.yml',
  ])
    assert.equal(changedStories(['docs/a.md', path], stats, index).all, true, path);
  assert.equal(changedStories(['docs/a.md'], { modules: [] }, index).all, true);
  assert.equal(changedStories(['docs/a.md'], stats, { entries: {} }).all, true);
  const missing = { modules: stats.modules.filter(({ name }) => !name.includes('Diff.stories')) };
  assert.equal(changedStories(['docs/a.md'], missing, index).all, true);
});

test('a file that names a style sheet before or after the change selects every story', () => {
  const styled = (path) => path === 'packages/editors/src/web/Flow.stories.tsx';
  assert.equal(changedStories(['packages/editors/src/web/Flow.stories.tsx'], stats, index, styled).all, true);
  // A style sheet that one story imports styles the others too, unnoticed until that import goes.
  const imports = execFileSync('git', ['grep', '-lE', "^import '[^']+\\.css'", '--', ':(glob)packages/**/src/**', 'packages/web/.storybook'], {
    cwd: new URL('..', import.meta.url),
    encoding: 'utf8',
  });
  assert.deepEqual(imports.trim().split('\n'), ['packages/web/.storybook/preview.tsx']);
});

test('the catalog jobs start for every path that is not known to stay outside', () => {
  for (const path of ['packages/editors/src/a.ts', 'tsconfig.base.json', '.node-version', 'scripts/test-timeouts.ts', 'anything/new'])
    assert.deepEqual(jobs(['docs/a.md', path]), { web: true, desktop: true }, path);
  assert.deepEqual(jobs(['apps/desktop/src-tauri/tauri.conf.json']), { web: false, desktop: true });
  assert.deepEqual(jobs(['docs/a.md', 'packages/native/src/a.ts', 'scripts/adoption.mjs']), { web: false, desktop: false });
});

test('a lost edge selects every story, also beside a path that is intact', () => {
  const without = (name, edge) => ({
    modules: stats.modules.flatMap((entry) => (entry.name !== name ? [entry] : edge ? [{ name, reasons: entry.reasons.filter(({ moduleName }) => moduleName !== edge) }] : [])),
  });
  const button = ['packages/web/src/ui/Button.tsx'];
  assert.equal(changedStories(button, stats, index).all, false);
  assert.equal(changedStories(button, without('./dist/index.js'), index).all, true);
  assert.equal(changedStories(button, without('./dist/index.js', './../editors/src/web/Flow.stories.tsx'), index).all, true);
  const branch = {
    modules: [...stats.modules.filter(({ name }) => name !== './src/ui/Button.tsx'), module('./src/ui/Button.tsx', './src/ui/Button.stories.tsx', './src/loop-a.ts')],
  };
  assert.equal(changedStories(button, branch, index).all, true);
});

test('each axe check opens a story in a look that is not the default of the preview', () => {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const [, theme, mode] = read('packages/web/.storybook/preview.tsx').match(/initialGlobals: \{ theme: '(\w+)', mode: '(\w+)'/);
  const webview = read('apps/desktop/scripts/axe-webview.mjs');
  assert.ok(!webview.includes(`const THEMES = ['${theme}'`) && !webview.includes(`const MODES = ['${mode}'`));
  const catalog = read('packages/web/e2e/catalog.ts');
  assert.ok(!catalog.match(/THEMES = \[.*'(\w+)'\]/)[1].includes(theme) && !catalog.match(/MODES = \[.*'(\w+)'\]/)[1].includes(mode));
  for (const spec of ['catalog-a11y', 'hover-contrast']) assert.match(read(`packages/web/e2e/${spec}.spec.ts`), /openStory\(page, s\.id, THEMES\.at\(-1\), MODES\.at\(-1\)\)/);
});

test('shards follow the share of selected stories, one at least', () => {
  assert.equal(shardCount({ all: true }, index), 12);
  assert.equal(shardCount({ all: true }, index, false), 6);
  assert.equal(shardCount({ all: false, ids: [] }, index), 1);
  assert.equal(shardCount({ all: false, ids: ['diff--one'] }, index), 3);
});

test('the specs take the selection and refuse one that does not fit the catalog', () => {
  const known = ['a', 'b'];
  assert.deepEqual([...selectedStories(known, undefined)], known);
  assert.deepEqual([...selectedStories(known, '{"all":true}')], known);
  assert.deepEqual([...selectedStories(known, '{"all":false,"ids":["b"]}')], ['b']);
  assert.deepEqual(
    [undefined, '{"all":true}', '{"all":false,"ids":["a"]}'].map((answer) => fewestStops(answer)),
    [11, 11, 0],
  );
  for (const answer of ['', '{}', '{"all":false}', '{"all":false,"ids":[]}', '{"all":false,"ids":["a","a"]}', '{"all":false,"ids":["c"]}'])
    assert.throws(() => selectedStories(known, answer), answer);
});
