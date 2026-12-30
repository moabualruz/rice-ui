// node --test for the shared catalog checks (packages/web/scripts/catalog-checks.mjs), the same runner the
// other script tests use. Fake request and page objects; no browsers.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

// The retry log path is read when the module loads, so it is set before the import below.
const retryDir = mkdtempSync(join(tmpdir(), 'rice-catalog-retries-'));
process.env.AXE_RETRY_LOG = join(retryDir, 'axe-retries.jsonl');

const { MODES, PAGE_LEVEL_RULES, RETRY_LOG, THEMES, WIDTHS, openStory, stories, switchedOffButtons, switchMode, withAxeRetry } = await import(
  '../packages/web/scripts/catalog-checks.mjs'
);
const { themes } = await import('../packages/tokens/src/values.ts');

after(() => rmSync(retryDir, { recursive: true, force: true }));

const story = (id, tags) => ({ id, type: 'story', title: 'Title', name: id, ...(tags ? { tags } : {}) });
const requestOf = (entries) => ({
  get: async () => ({ ok: () => true, status: () => 200, json: async () => ({ entries }) }),
});

function fakePage() {
  const calls = { emulateMedia: [], goto: [], waitForSelector: [], waitForLoadState: [], locator: [], locatorWait: [], evaluate: [] };
  return {
    calls,
    async emulateMedia(options) {
      assert.equal(calls.goto.length + calls.evaluate.length, 0, 'the browser prefers the mode before the page runs with it');
      calls.emulateMedia.push(options);
    },
    async goto(url) {
      calls.goto.push(url);
    },
    async waitForSelector(selector) {
      calls.waitForSelector.push(selector);
    },
    async waitForLoadState(state) {
      calls.waitForLoadState.push(state);
    },
    locator(selector) {
      calls.locator.push(selector);
      return {
        async waitFor(options) {
          calls.locatorWait.push(options);
        },
      };
    },
    async evaluate(pageFunction, args) {
      calls.evaluate.push([pageFunction, args]);
    },
  };
}

const clearRetryLog = () => rmSync(RETRY_LOG, { force: true });
const retryLines = () => {
  try {
    return readFileSync(RETRY_LOG, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
};

test('stories keeps story entries and splits them by the negative tag', async () => {
  const request = requestOf({
    'a--one': story('a--one'),
    'a--neg': story('a--neg', ['negative']),
    'docs--x': { id: 'docs--x', type: 'docs', title: 'Docs', name: 'x' },
  });
  assert.deepEqual(
    (await stories(request)).map((entry) => entry.id),
    ['a--one'],
  );
  assert.deepEqual(
    (await stories(request, { negative: true })).map((entry) => entry.id),
    ['a--neg'],
  );
});

test('stories honours STORY_FILTER on the story id', async () => {
  process.env.STORY_FILTER = '^a--neg$';
  try {
    const request = requestOf({ 'a--one': story('a--one'), 'a--neg': story('a--neg', ['negative']), 'b--two': story('b--two') });
    assert.deepEqual(
      (await stories(request, { negative: true })).map((entry) => entry.id),
      ['a--neg'],
    );
    assert.deepEqual(
      (await stories(request)).map((entry) => entry.id),
      [],
    );
  } finally {
    delete process.env.STORY_FILTER;
  }
});

test('a broken index answer throws instead of looking like an empty catalog', async () => {
  await assert.rejects(stories({ get: async () => ({ ok: () => false, status: () => 404, json: async () => ({ entries: {} }) }) }), /HTTP 404/);
  await assert.rejects(stories({ get: async () => ({ ok: () => true, status: () => 200, json: async () => ({}) }) }), /no entries/);
  await assert.rejects(stories({ get: async () => ({ ok: () => true, status: () => 200, json: async () => ({ entries: {} }) }) }), /no entries/);
});

test('openStory loads the story in the default theme and mode', async () => {
  const page = fakePage();
  await openStory(page, 'a--one');
  assert.deepEqual(page.calls.goto, [`/iframe.html?id=a--one&viewMode=story&globals=theme:${THEMES[0]};mode:${MODES[0]}`]);
  assert.deepEqual(page.calls.waitForSelector, ['body.sb-show-main']);
  assert.deepEqual(page.calls.waitForLoadState, ['networkidle']);
  assert.deepEqual(page.calls.locator, [`html[data-theme="${THEMES[0]}"][data-mode="${MODES[0]}"]`]);
  assert.deepEqual(page.calls.locatorWait, [{ state: 'attached' }]);
});

test('openStory takes an explicit theme and mode', async () => {
  const page = fakePage();
  await openStory(page, 'a--one', 'terminal', 'light');
  assert.deepEqual(page.calls.emulateMedia, [{ colorScheme: 'light' }]);
  assert.deepEqual(page.calls.goto, ['/iframe.html?id=a--one&viewMode=story&globals=theme:terminal;mode:light']);
  assert.deepEqual(page.calls.locator, ['html[data-theme="terminal"][data-mode="light"]']);
});

test('switchMode sets both attributes and waits for them', async () => {
  const page = fakePage();
  await switchMode(page, 'atelier', 'light');
  assert.deepEqual(page.calls.emulateMedia, [{ colorScheme: 'light' }]);
  assert.equal(page.calls.evaluate.length, 1);
  assert.equal(typeof page.calls.evaluate[0][0], 'function');
  assert.deepEqual(page.calls.evaluate[0][1], ['atelier', 'light']);
  assert.deepEqual(page.calls.locator, ['html[data-theme="atelier"][data-mode="light"]']);
  assert.deepEqual(page.calls.locatorWait, [{ state: 'attached' }]);
});

test('withAxeRetry retries the race once, logs it and reports the result once', async () => {
  clearRetryLog();
  let attempts = 0;
  const seen = [];
  const value = await withAxeRetry(
    'label',
    async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('Error: Axe is already running');
      return { violations: [] };
    },
    { onResult: (result) => seen.push(result) },
  );
  assert.equal(attempts, 2);
  assert.deepEqual(value, { violations: [] });
  assert.deepEqual(seen, [{ violations: [] }]);
  const lines = retryLines();
  assert.equal(lines.length, 1);
  assert.equal(lines[0].label, 'label');
  assert.ok(!Number.isNaN(Date.parse(lines[0].at)));
});

test('withAxeRetry throws a second race', async () => {
  clearRetryLog();
  let attempts = 0;
  const seen = [];
  await assert.rejects(
    withAxeRetry(
      'label',
      async () => {
        attempts += 1;
        throw new Error('Axe is already running');
      },
      { onResult: (result) => seen.push(result) },
    ),
    /Axe is already running/,
  );
  assert.equal(attempts, 2);
  assert.deepEqual(seen, []);
  assert.equal(retryLines().length, 1);
});

test('withAxeRetry throws any other error at once', async () => {
  clearRetryLog();
  let attempts = 0;
  const seen = [];
  await assert.rejects(
    withAxeRetry(
      'label',
      async () => {
        attempts += 1;
        throw new Error('boom');
      },
      { onResult: (result) => seen.push(result) },
    ),
    /boom/,
  );
  assert.equal(attempts, 1);
  assert.deepEqual(seen, []);
  assert.equal(retryLines().length, 0);
});

test('withAxeRetry calls onResult exactly once for a completed result', async () => {
  clearRetryLog();
  const seen = [];
  const value = await withAxeRetry('label', async () => 42, { onResult: (result) => seen.push(result) });
  assert.equal(value, 42);
  assert.deepEqual(seen, [42]);
  assert.equal(await withAxeRetry('label', async () => 7), 7);
});

test('THEMES and MODES equal what the tokens package defines', () => {
  assert.deepEqual([...THEMES], Object.keys(themes));
  const modes = [...new Set(Object.values(themes).flatMap((theme) => Object.keys(theme)))];
  assert.deepEqual([...MODES], modes);
});

test('WIDTHS and PAGE_LEVEL_RULES carry the gate values', () => {
  assert.deepEqual([...WIDTHS], [320, 1280]);
  assert.deepEqual([...PAGE_LEVEL_RULES], ['landmark-one-main', 'page-has-heading-one', 'region']);
});

test('switchedOffButtons names a button that is disabled by its own call and no other', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'rice-buttons-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const found = (tag, options) => {
    writeFileSync(join(root, 'Screen.tsx'), `export const Screen = () => (\n  <Page>\n    ${tag}\n  </Page>\n);\n`);
    return switchedOffButtons(root, options).length;
  };
  for (const tag of [
    '<Button isDisabled={save.pending}>Save</Button>',
    '<Button onPress={() => run(a > 1)} isPending={save.pending} isDisabled={!name || save.pending}>Save</Button>',
    '<ActionButton label={`a ${b} >`} disabled={busy} />',
    '<Button isPending={save.pending} isDisabled={busy}>Save</Button>',
    '<Button isPending={enabled && save.pending} isDisabled={!enabled || save.pending}>Save</Button>',
  ]) {
    assert.equal(found(tag), 1, tag);
  }
  for (const tag of [
    '<Button isPending={save.pending} isDisabled={!name}>Save</Button>',
    '<Button isPending={save.pending} isDisabled={remove.pending}>Save</Button>',
    '<Button isPending={save.pending} isDisabled={busy && !save.pending}>Save</Button>',
    '<Button isPending={focused && busy} disabled={!focused && busy}>More</Button>',
    "<Button isDisabled={state === 'pending'}>Approve</Button>",
    '<ButtonGroup isDisabled={busy} />',
    '<Field isDisabled={busy} />',
  ]) {
    assert.equal(found(tag), 0, tag);
  }
  assert.equal(found('<Field isDisabled={busy} />', { tags: ['Field'] }), 1);
  assert.equal(found('<Button isDisabled={sending}>Send</Button>', { waiting: /\bsending\b/ }), 1);

  mkdirSync(join(root, 'part'));
  writeFileSync(join(root, 'part', 'Part.tsx'), '<Button\n  isDisabled={busy}\n>');
  writeFileSync(join(root, 'part', 'Part.test.tsx'), '<Button isDisabled={busy}>');
  assert.deepEqual(switchedOffButtons(root), [`${join('part', 'Part.tsx')}:1: <Button isDisabled={busy} >`]);
});

test('switchedOffButtons refuses a folder without screens', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'rice-buttons-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  assert.throws(() => switchedOffButtons(root), /no \.tsx file/);
});
