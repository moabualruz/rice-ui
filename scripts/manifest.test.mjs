import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  buildManifest,
  COMPONENTS_DIR,
  CONTRACT_BASELINE_PATH,
  checkManifest,
  collapseEntries,
  expandComponent,
  exportedNames,
  exportedValues,
  installedVersions,
  LEGACY_DIR,
  layoutProblems,
  loadEntries,
  OUTPUT_PATH,
  render,
  rendererProblems,
  storyExports,
} from './manifest.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const script = fileURLToPath(new URL('./manifest.mjs', import.meta.url));
const real = loadEntries(root);
const exportsOf = {
  '@moabualruz/rice-ui-web': real.filter((e) => e.entry.package === '@moabualruz/rice-ui-web').flatMap((e) => e.entry.symbols),
  '@moabualruz/rice-ui-native': real.filter((e) => e.entry.package === '@moabualruz/rice-ui-native').flatMap((e) => e.entry.symbols),
};
const clone = (value) => structuredClone(value);
// check runs the checker over modified entries with the committed manifest regenerated from them, so a seeded
// fault is the only thing that can fail.
function check(mutate, options = {}) {
  const entries = clone(real);
  mutate(entries);
  return checkManifest(root, { exports: options.exports ?? exportsOf, entries, committed: render(buildManifest(entries)), lookup: options.lookup, baseline: options.baseline });
}
const named = (entries, name, pkg = '@moabualruz/rice-ui-web') => entries.find((e) => e.entry.name === name && e.entry.package === pkg).entry;

test('the repository manifest is sound against the real package indexes, licenses and files', () => {
  assert.deepEqual(checkManifest(root), []);
});

test('entries exist for every current export named by the ticket', () => {
  const web = exportedValues(join(root, 'packages/web/src/index.ts'));
  const native = exportedValues(join(root, 'packages/native/src/index.ts'));
  for (const name of ['ActionButton', 'Dialog', 'DataTable', 'Button', 'IconButton', 'Status', 'Badge', 'Gauge', 'LineChart', 'BarChart', 'Spark', 'Icon'])
    assert.ok(web.includes(name), name);
  for (const name of ['Button', 'Dialog', 'DataTable', 'LineChart', 'ThemeProvider']) assert.ok(native.includes(name), name);
  assert.ok(!web.includes('ActionButtonProps'), 'type-only exports are not value symbols');
  const manifest = JSON.parse(readFileSync(join(root, OUTPUT_PATH), 'utf8'));
  const covered = (pkg) => new Set(manifest.components.filter((c) => c.package === pkg).flatMap((c) => c.symbols));
  for (const name of web) assert.ok(covered('@moabualruz/rice-ui-web').has(name), `web ${name}`);
  for (const name of native) assert.ok(covered('@moabualruz/rice-ui-native').has(name), `native ${name}`);
});

test('an exported symbol with no entry fails, and so does an entry naming a symbol that is not exported', () => {
  const missing = checkManifest(root, { exports: { ...exportsOf, '@moabualruz/rice-ui-web': [...exportsOf['@moabualruz/rice-ui-web'], 'Tabsy'] } });
  assert.ok(
    missing.some((p) => p.includes('exported symbol Tabsy has no manifest entry')),
    missing.join('\n'),
  );
  const stale = check((entries) => named(entries, 'Kbd').symbols.push('Ghost'));
  assert.ok(
    stale.some((p) => p.includes('names Ghost, which the package index does not export')),
    stale.join('\n'),
  );
});

test('a license outside the allow-list fails; MPL-2.0 passes only for a dev-scope library', () => {
  const gpl = check((entries) => (named(entries, 'Dialog').base[0].license = 'GPL-3.0-only'), {
    lookup: (name) => ({ version: named(clone(real), 'Dialog').base.find((b) => b.name === name)?.version, license: 'GPL-3.0-only' }),
  });
  assert.ok(
    gpl.some((p) => p.includes('outside the allow-list')),
    gpl.join('\n'),
  );

  const lookup = (license) => (name) => {
    const lib = real.flatMap((e) => e.entry.base).find((b) => b.name === name);
    return { version: lib.version, license };
  };
  const mplRuntime = check((entries) => (named(entries, 'Dialog').base[0].license = 'MPL-2.0'), { lookup: lookup('MPL-2.0') });
  assert.ok(
    mplRuntime.some((p) => p.includes('react-aria-components') && p.includes('outside the allow-list')),
    mplRuntime.join('\n'),
  );
  const mplDev = check(() => {}, {
    lookup: (name) => ({
      version: real.flatMap((e) => e.entry.base).find((b) => b.name === name).version,
      license: real.flatMap((e) => e.entry.base).find((b) => b.name === name).license,
    }),
  });
  assert.deepEqual(mplDev, [], 'axe-core is dev scope with MPL-2.0');
});

test('a declared version or license that differs from the installed package fails; a missing package fails', () => {
  const entries = (e) => named(e, 'Dialog').base;
  const wrongVersion = check((e) => (entries(e)[0].version = '9.9.9'));
  assert.ok(
    wrongVersion.some((p) => p.includes(`is ${named(real, 'Dialog').base[0].version} when installed, the manifest says 9.9.9`)),
    wrongVersion.join('\n'),
  );
  const wrongLicense = check((e) => (entries(e)[0].license = 'MIT'));
  assert.ok(
    wrongLicense.some((p) => p.includes('declares license Apache-2.0, the manifest says MIT')),
    wrongLicense.join('\n'),
  );
  const missing = check(() => {}, { lookup: () => undefined });
  assert.ok(
    missing.some((p) => p.includes('is not installed')),
    missing.join('\n'),
  );
});

test('missing story, test and evidence paths fail, and a component needs a test', () => {
  const gone = check((e) => {
    const a = named(e, 'Dialog');
    a.stories.push('packages/web/src/aria/Nope.stories.tsx');
    a.tests.push('packages/web/src/aria/Nope.test.tsx');
    a.accessibility.evidence.push('docs/nothing-here.md');
  });
  for (const path of ['Nope.stories.tsx', 'Nope.test.tsx', 'docs/nothing-here.md'])
    assert.ok(
      gone.some((p) => p.includes(path)),
      path,
    );
  const noTest = check((e) => (named(e, 'Kbd').tests = []));
  assert.ok(
    noTest.some((p) => p.includes('a component needs at least one test')),
    noTest.join('\n'),
  );
});

test('schema violations fail: unknown property, fallback without a reason, bad package, bad version', () => {
  const extra = check((e) => (named(e, 'Kbd').surprise = true));
  assert.ok(
    extra.some((p) => p.includes('schema:') && p.includes('must NOT have additional properties')),
    extra.join('\n'),
  );
  const noReason = check((e) => (named(e, 'Kbd').platforms.native = { status: 'fallback' }));
  assert.ok(
    noReason.some((p) => p.includes("must have required property 'reason'")),
    noReason.join('\n'),
  );
  const badPackage = check((e) => (named(e, 'Kbd').package = '@other/ui'));
  assert.ok(
    badPackage.some((p) => p.includes('schema:')),
    badPackage.join('\n'),
  );
  const badVersion = check((e) => (named(e, 'Dialog').base[0].version = '^1.22.1'));
  assert.ok(
    badVersion.some((p) => p.includes('schema:') && p.includes('pattern')),
    badVersion.join('\n'),
  );
});

test('an origin record is written or adapted; an adapted one needs the repository, the full revision, the paths and the stated license', () => {
  const adapted = {
    kind: 'adapted',
    contributor: 'rice-ai-gateway S00-07',
    repository: 'https://github.com/example/source',
    revision: '04dfcbb7128982d78b63a2ecb15f6d20c7305f44',
    paths: ['web/src/components/ui/kbd.tsx'],
    license: 'AGPL-3.0-or-later',
    adapted: ['visual design'],
    note: 'The look follows the source; the code is written for the kit stack.',
  };
  assert.deepEqual(
    check((e) => (named(e, 'Kbd').origin = adapted)),
    [],
  );
  assert.deepEqual(
    check((e) => (named(e, 'Kbd').origin = { kind: 'written', contributor: 'rice-ai-gateway S00-07', note: 'Written here for the kit stack.' })),
    [],
  );
  for (const [field, value] of [
    ['revision', '04dfcbb'],
    ['paths', []],
    ['adapted', ['styling']],
    ['license', undefined],
  ]) {
    const origin = { ...adapted, [field]: value };
    if (value === undefined) delete origin[field];
    const problems = check((e) => (named(e, 'Kbd').origin = origin));
    assert.ok(
      problems.some((p) => p.includes('schema:') && p.includes('/origin')),
      `${field}: ${problems.join('\n')}`,
    );
  }
});

test('platform claims must agree with the package, and counterparts must resolve', () => {
  const both = check((e) => (named(e, 'Badge').platforms.native = { status: 'available' }));
  assert.ok(
    both.some((p) => p.includes('native cannot be available for an entry of @moabualruz/rice-ui-web')),
    both.join('\n'),
  );
  const noWeb = check((e) => (named(e, 'Dialog').platforms.tauri = { status: 'unavailable', reason: 'a made up reason' }));
  assert.ok(
    noWeb.some((p) => p.includes('tauri must be available')),
    noWeb.join('\n'),
  );
  const nativeWeb = check((e) => (named(e, 'Button', '@moabualruz/rice-ui-native').platforms.web = { status: 'available' }));
  assert.ok(
    nativeWeb.some((p) => p.includes('web cannot be available')),
    nativeWeb.join('\n'),
  );
  const dangling = check((e) => (named(e, 'Dialog').platforms.native.counterpart = '@moabualruz/rice-ui-native:Nothing'));
  assert.ok(
    dangling.some((p) => p.includes('counterpart @moabualruz/rice-ui-native:Nothing is not in the manifest')),
    dangling.join('\n'),
  );
});

test('duplicate entries and symbols fail; a screen reader run cannot be claimed without a record', () => {
  const dup = check((e) => named(e, 'Kbd').symbols.push('Seg'));
  assert.ok(
    dup.some((p) => p.includes('symbol Seg is also claimed by')),
    dup.join('\n'),
  );
  const run = check((e) => (named(e, 'Kbd').accessibility.screenReader = 'run'));
  assert.ok(
    run.some((p) => p.includes('screenReader "run" needs an evidence record')),
    run.join('\n'),
  );
});

test('a screen reader run is accepted with its scenario script and a record, and refused with only one of them', () => {
  const record = 'docs/prototype-evidence/overlays/android-s8-sheet.txt';
  const script = 'apps/native-playground/a11y/android-overlays-scenarios.sh';
  const both = check((e) => {
    named(e, 'Kbd').accessibility.screenReader = 'run';
    named(e, 'Kbd').accessibility.evidence.push(script, record);
  });
  assert.ok(!both.some((p) => p.includes('screenReader "run"')), both.join('\n'));
  const onlyScript = check((e) => {
    named(e, 'Kbd').accessibility.screenReader = 'run';
    named(e, 'Kbd').accessibility.evidence.push(script);
  });
  assert.ok(
    onlyScript.some((p) => p.includes('screenReader "run" needs an evidence record')),
    onlyScript.join('\n'),
  );
});

test('a committed manifest that drifted from the metadata fails', () => {
  const entries = clone(real);
  const drift = checkManifest(root, { exports: exportsOf, entries, committed: render(buildManifest(real)).replace('"schemaVersion": 1', '"schemaVersion": 2') });
  assert.ok(
    drift.some((p) => p.includes('is not what the generator produces')),
    drift.join('\n'),
  );
  const none = checkManifest(root, { exports: exportsOf, entries: clone(real), committed: undefined });
  assert.deepEqual(none, [], 'the committed file on disk matches');
});

test('exportedValues reads the index syntactically: values in, types out, export-star refused, same answer without a build', () => {
  const dir = mkdtempSync(join(tmpdir(), 'exports-'));
  try {
    const file = join(dir, 'index.ts');
    writeFileSync(
      file,
      "export type { A } from './a';\nexport { b, type B2, c } from './b';\nexport const d = 1;\nexport function e() {}\nexport interface F {}\nexport class G {}\nexport type { H };\nimport type { H } from './h';\n",
    );
    assert.deepEqual(exportedValues(file), ['b', 'c', 'd', 'e', 'G'].sort());
    writeFileSync(file, "export * from './a';\n");
    assert.throws(() => exportedValues(file), /hides exports/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the CLI: check passes on this checkout, an unknown command exits 2', () => {
  const ok = spawnSync(process.execPath, [script, 'check'], { encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /manifest: ok \(\d+ entries\)/);
  assert.equal(spawnSync(process.execPath, [script, 'nonsense'], { encoding: 'utf8' }).status, 2);
});

test('installed versions go into a component file, a changed license or a missing package does not', () => {
  const text = (a, b, c) =>
    JSON.stringify(
      {
        name: 'X',
        base: [
          ['a', a, 'MIT'],
          ['b', b, 'MIT'],
          ['c', c, 'MIT'],
        ].map(([name, version, license]) => ({ name, version, license, scope: 'runtime' })),
      },
      null,
      2,
    );
  const installed = { a: { version: '1.1.0', license: 'MIT' }, b: { version: '1.1.0', license: 'BUSL-1.1' } };
  assert.equal(
    installedVersions(text('1.0.0', '1.0.0', '1.0.0'), (name) => installed[name]),
    text('1.1.0', '1.0.0', '1.0.0'),
  );
  // Every base library in the repository is written in the form that this finds.
  const libraries = real.flatMap((e) => e.entry.base.map((lib) => lib.name));
  const found = new Set();
  for (const { file } of real) installedVersions(readFileSync(join(root, file), 'utf8'), (name) => void found.add(name));
  assert.deepEqual(
    [...new Set(libraries)].filter((name) => !found.has(name)),
    [],
  );
});

test('story conventions: every web component names its seven cases, and a missing or unexported story fails', () => {
  assert.deepEqual(checkManifest(root), []);
  const without = check((entries) => delete named(entries, 'Badge').storyConventions);
  assert.ok(
    without.some((p) => p.includes('needs storyConventions')),
    without.join('\n'),
  );
  const ghost = check((entries) => (named(entries, 'Badge').storyConventions.error = 'NoSuchStory'));
  assert.ok(
    ghost.some((p) => p.includes('storyConventions.error names story NoSuchStory')),
    ghost.join('\n'),
  );
  const naDefault = check((entries) => (named(entries, 'Badge').storyConventions.default = { na: 'there is nothing to show by default' }));
  assert.ok(
    naDefault.some((p) => p.includes('default must name a story')),
    naDefault.join('\n'),
  );
  const noFile = check((entries) => (named(entries, 'Badge').stories = []));
  assert.ok(
    noFile.some((p) => p.includes('needs a story file')),
    noFile.join('\n'),
  );
  const shortReason = check((entries) => (named(entries, 'Badge').storyConventions.disabled = { na: 'no' }));
  assert.ok(
    shortReason.some((p) => p.includes('schema')),
    shortReason.join('\n'),
  );
});

test('storyExports reads exported stories and ignores the default meta export', () => {
  const dir = mkdtempSync(join(tmpdir(), 'stories-'));
  try {
    const file = join(dir, 'X.stories.tsx');
    writeFileSync(
      file,
      'const meta = {};\nexport default meta;\nexport const A = {};\nexport const B = {}, C = {};\nconst D = {};\nexport { D };\nexport function notAStory() {}\n',
    );
    assert.deepEqual(storyExports(file), ['A', 'B', 'C', 'D']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// One public name and one props contract per component (docs/STANDARD.md).
const pending = JSON.parse(readFileSync(join(root, CONTRACT_BASELINE_PATH), 'utf8')).pending;
const nativeNamed = (entries, name) => named(entries, name, '@moabualruz/rice-ui-native');

test('a counterpart with another name fails: one public name per component', () => {
  const drift = check((entries) => (nativeNamed(entries, 'Button').platforms.web.counterpart = '@moabualruz/rice-ui-web:ActionButton'));
  assert.ok(
    drift.some((p) => p.includes('has another name; one public name per component')),
    drift.join('\n'),
  );
});

test('a component offered by both packages needs the same shared contract on both entries, unless the baseline lists it', () => {
  const grown = check(() => {}, { baseline: pending.filter((name) => name !== 'Badge') });
  assert.ok(
    grown.some((p) => p.includes('Badge is offered by both packages') && p.includes('the baseline may not grow')),
    grown.join('\n'),
  );
  const oneSided = check((entries) => delete nativeNamed(entries, 'Pagination').contract);
  assert.ok(
    oneSided.some((p) => p.includes('declare the same contract on both entries')),
    oneSided.join('\n'),
  );
  const differs = check((entries) => (nativeNamed(entries, 'Pagination').contract.props = 'LoadMoreProps'));
  assert.ok(
    differs.some((p) => p.includes('Pagination contract differs between packages')),
    differs.join('\n'),
  );
});

test('the contract baseline only shrinks: a converted, unpaired, repeated or unsorted name fails', () => {
  const converted = check(() => {}, { baseline: [...pending, 'Pagination'].sort() });
  assert.ok(
    converted.some((p) => p.includes('Pagination has a contract now; remove it from the baseline')),
    converted.join('\n'),
  );
  const unpaired = check(() => {}, { baseline: [...pending, 'Kbd'].sort() });
  assert.ok(
    unpaired.some((p) => p.includes('Kbd is not offered by both packages')),
    unpaired.join('\n'),
  );
  const twice = check(() => {}, { baseline: [...pending, pending[0]].sort() });
  assert.ok(
    twice.some((p) => p.includes('lists a name twice')),
    twice.join('\n'),
  );
  const unsorted = check(() => {}, { baseline: [...pending].reverse() });
  assert.ok(
    unsorted.some((p) => p.includes('must be sorted')),
    unsorted.join('\n'),
  );
});

test('a contract must exist, export its props type through the contracts subpath, and be taken by the renderer', () => {
  const missing = check((entries) => {
    named(entries, 'Pagination').contract.file = 'packages/core/src/contracts/Nothing.contract.ts';
    nativeNamed(entries, 'Pagination').contract.file = 'packages/core/src/contracts/Nothing.contract.ts';
  });
  assert.ok(
    missing.some((p) => p.includes('contract file does not exist')),
    missing.join('\n'),
  );
  const wrongRenderer = check((entries) => (named(entries, 'Pagination').contract.implementation = 'packages/web/src/data/SearchResults.tsx'));
  assert.ok(
    wrongRenderer.some((p) => p.includes('does not import PaginationProps')),
    wrongRenderer.join('\n'),
  );
  const crossed = check((entries) => (named(entries, 'Pagination').contract.implementation = 'packages/native/src/data/Pagination.tsx'));
  assert.ok(
    crossed.some((p) => p.includes('is outside @moabualruz/rice-ui-web')),
    crossed.join('\n'),
  );
});

test('rendererProblems refuses a renderer that widens, renames or omits the contract props type', () => {
  const dir = mkdtempSync(join(tmpdir(), 'renderer-'));
  try {
    const file = join(dir, 'X.tsx');
    const head = "import type { XProps } from '@moabualruz/rice-ui-core/contracts';\n";
    writeFileSync(file, `${head}export function X(props: XProps) { return null; }\n`);
    assert.deepEqual(rendererProblems(file, 'X', 'XProps'), []);
    writeFileSync(file, `${head}export const X = ({ a }: XProps) => null;\n`);
    assert.deepEqual(rendererProblems(file, 'X', 'XProps'), []);
    writeFileSync(file, `${head}export function X(props: XProps & { style?: object }) { return null; }\n`);
    assert.match(rendererProblems(file, 'X', 'XProps').join('\n'), /must take exactly XProps/);
    writeFileSync(file, 'type XProps = { a: string };\nexport function X(props: XProps) { return null; }\n');
    assert.match(rendererProblems(file, 'X', 'XProps').join('\n'), /does not import XProps/);
    writeFileSync(file, `${head}function X(props: XProps) { return null; }\n`);
    assert.match(rendererProblems(file, 'X', 'XProps').join('\n'), /does not export a function component X/);
    writeFileSync(file, "export type { A } from './a';\nexport type B = 1;\nexport interface C {}\nexport const d = 1;\n");
    assert.deepEqual(exportedNames(file), ['A', 'B', 'C', 'd']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an editors subpath entry is checked as its side, against its own index and contracts subpath', () => {
  const add = (entries) => {
    const web = clone(named(entries, 'Pagination'));
    Object.assign(web, { name: 'EditorProbe', symbols: ['EditorProbe'], package: '@moabualruz/rice-ui-editors/web' });
    web.platforms.native = { status: 'unavailable', reason: 'a probe for the editors subpath' };
    entries.push({ file: 'probe.json', entry: web });
    return web;
  };
  const exports = { ...exportsOf, '@moabualruz/rice-ui-editors/web': ['EditorProbe'], '@moabualruz/rice-ui-editors/native': [] };
  const problems = check(
    (entries) => {
      const web = add(entries);
      web.platforms.native = { status: 'available' };
      delete web.storyConventions;
    },
    { exports },
  );
  assert.ok(
    problems.some((p) => p.includes('native cannot be available for an entry of @moabualruz/rice-ui-editors/web')),
    problems.join('\n'),
  );
  assert.ok(
    problems.some((p) => p.includes('a web component needs storyConventions')),
    problems.join('\n'),
  );
  assert.ok(
    problems.some((p) => p.includes('is not exported through @moabualruz/rice-ui-editors/contracts')),
    problems.join('\n'),
  );
  assert.ok(
    problems.some((p) => p.includes('is outside @moabualruz/rice-ui-editors/web')),
    problems.join('\n'),
  );
  const unexported = check((entries) => add(entries), { exports: { ...exportsOf, '@moabualruz/rice-ui-editors/web': [] } });
  assert.ok(
    unexported.some((p) => p.includes('manifest names EditorProbe, which the package index does not export')),
    unexported.join('\n'),
  );
});

// One package-neutral file per component (docs/STANDARD.md), expanded into one entry per package.
test('a package-neutral component expands into per-package entries and collapses back to the same file', () => {
  const pagination = real.filter((e) => e.entry.name === 'Pagination');
  assert.equal(pagination.length, 2);
  assert.ok(pagination.every((e) => e.file === `${COMPONENTS_DIR}/Pagination.json`));
  const file = JSON.parse(readFileSync(join(root, COMPONENTS_DIR, 'Pagination.json'), 'utf8'));
  const { $schema, ...component } = file;
  assert.ok($schema);
  assert.deepEqual(collapseEntries(pagination.map((e) => e.entry)), component);
  const expanded = expandComponent('x.json', component).map((e) => e.entry);
  assert.deepEqual(
    expanded.map((e) => e.contract.implementation),
    ['packages/native/src/data/Pagination.tsx', 'packages/web/src/data/Pagination.tsx'],
  );
  assert.deepEqual(expandComponent('y.json', { name: 'Plain', implementations: { '@moabualruz/rice-ui-web': { kind: 'utility' } } })[0].entry, {
    name: 'Plain',
    package: '@moabualruz/rice-ui-web',
    kind: 'utility',
  });
});

test('a component split across the two layouts, or a neutral file named after another component, fails', () => {
  const split = clone(real);
  const native = split.find((e) => e.entry.name === 'Pagination' && e.entry.package === '@moabualruz/rice-ui-native');
  native.file = `${LEGACY_DIR}/native.Pagination.json`;
  assert.match(layoutProblems(split).join('\n'), /Pagination has entries in both layouts/);
  const misnamed = clone(real);
  misnamed.find((e) => e.entry.name === 'Badge').file = `${COMPONENTS_DIR}/Chip.json`;
  assert.match(layoutProblems(misnamed).join('\n'), /Chip.json: the file must be named Badge.json/);
  assert.deepEqual(layoutProblems(real), []);
});

test('the component schema refuses a name, package or contract inside an implementation', () => {
  const dir = mkdtempSync(join(tmpdir(), 'manifest-neutral-'));
  try {
    for (const rel of ['manifest/components', 'packages/web/manifest']) mkdirSync(join(dir, rel), { recursive: true });
    cpSync(join(root, 'manifest/component.schema.json'), join(dir, 'manifest/component.schema.json'));
    cpSync(join(root, 'packages/web/manifest/components.schema.json'), join(dir, 'packages/web/manifest/components.schema.json'));
    cpSync(join(root, CONTRACT_BASELINE_PATH), join(dir, CONTRACT_BASELINE_PATH));
    writeFileSync(join(dir, 'manifest/components/Bad.json'), JSON.stringify({ name: 'Bad', implementations: { '@moabualruz/rice-ui-web': { name: 'Bad', kind: 'utility' } } }));
    const problems = checkManifest(dir, { exports: { '@moabualruz/rice-ui-web': [], '@moabualruz/rice-ui-native': [] }, committed: '' });
    assert.ok(
      problems.some((p) => p.startsWith('manifest/components/Bad.json: schema')),
      problems.join('\n'),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
