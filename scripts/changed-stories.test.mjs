import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fewestStops, selectedStories } from '../packages/web/e2e/selection.ts';
import { changedStories, shardCount } from './changed-stories.mjs';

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
  ],
};
const ids = (...changed) => changedStories(changed, stats, index).ids;

test('a change selects the stories that import it, through compiled packages and the web bundle', () => {
  assert.deepEqual(ids('packages/web/src/viewers/Diff.tsx'), ['diff--one', 'flow--one']);
  assert.deepEqual(ids('packages/web/src/ui/Button.tsx'), ['button--one', 'button--two', 'flow--one']);
  assert.deepEqual(ids('packages/core/src/toast.ts'), ['diff--one']);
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

test('shards follow the share of selected stories, one at least', () => {
  assert.equal(shardCount({ all: true }, index), 16);
  assert.equal(shardCount({ all: true }, index, false), 6);
  assert.equal(shardCount({ all: false, ids: [] }, index), 1);
  assert.equal(shardCount({ all: false, ids: ['diff--one'] }, index), 4);
});

test('the specs take the selection and refuse one that does not fit the catalog', () => {
  const known = ['a', 'b'];
  assert.deepEqual([...selectedStories(known, undefined)], known);
  assert.deepEqual([...selectedStories(known, '{"all":true}')], known);
  assert.deepEqual([...selectedStories(known, '{"all":false,"ids":["b"]}')], ['b']);
  assert.deepEqual([...selectedStories(known, '{"all":false,"ids":[]}')], []);
  assert.deepEqual(
    [undefined, '{"all":true}', '{"all":false,"ids":[]}'].map((answer) => fewestStops(answer)),
    [11, 11, 0],
  );
  for (const answer of ['', '{}', '{"all":false}', '{"all":false,"ids":["c"]}']) assert.throws(() => selectedStories(known, answer), answer);
});
