import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkBoundaries } from './check-boundaries.mjs';

const repository = resolve(dirname(fileURLToPath(import.meta.url)), '..');
function fixture(t) {
  const root = mkdtempSync(join(process.env.RICE_UI_TEST_TMPDIR ?? tmpdir(), 'rice-ui-boundaries-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (path, content) => {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, typeof content === 'string' ? content : `${JSON.stringify(content)}\n`);
    return file;
  };
  const manifest = (name, extra = {}) =>
    write(`packages/${name}/package.json`, {
      name: `@moabualruz/rice-ui-${name}`,
      version: '0.5.0',
      exports: {
        '.': './src/index.ts',
        ...(name === 'core' ? { './federation': './src/index.ts', './data': './src/index.ts' } : {}),
        ...(name === 'tokens' ? { './themes.css': './src/themes.css' } : {}),
      },
      ...extra,
    });
  for (const name of ['tokens', 'core', 'web', 'native']) {
    manifest(name);
    write(`packages/${name}/src/index.ts`, 'export {};\n');
    write(`packages/${name}/tsconfig.json`, { compilerOptions: { moduleResolution: 'bundler', module: 'esnext', target: 'es2022', resolveJsonModule: true } });
  }
  return { root, write, manifest };
}
const hasRule = (failures, rule) => failures.some((failure) => failure.rule === rule);

test('current source graph allows shared headless models and hooks without product dependencies', () => {
  assert.deepEqual(checkBoundaries(repository), []);
});

test('generic core runtime federation and data imports are allowed on both platforms', (t) => {
  const { root, write, manifest } = fixture(t);
  for (const name of ['web', 'native']) {
    manifest(name, { dependencies: { '@moabualruz/rice-ui-core': '0.5.0', '@moabualruz/rice-ui-tokens': '0.5.0' } });
    write(
      `packages/${name}/src/index.ts`,
      "import { useFederationPanel } from '@moabualruz/rice-ui-core/federation';\nimport type { Count } from '@moabualruz/rice-ui-core/data';\n",
    );
  }
  write(
    'packages/core/src/index.ts',
    'const document = { value: 1 }; export const local = document.value;\nexport type Fetcher = typeof fetch; export const origin = globalThis.location?.origin;\n',
  );
  assert.deepEqual(checkBoundaries(root), []);
});

test('negative control: declarations, re-exports, import types, require and dynamic imports all enforce edges', (t) => {
  const { root, write } = fixture(t);
  write(
    'packages/core/src/bad.ts',
    [
      "import type { Product } from '@moabualruz/rice-observe-api';",
      "export * from '@moabualruz/rice-catalog/store';",
      "type Secret = import('@moabualruz/rice-review-api').Secret;",
      "import Client = require('@moabualruz/rice-index');",
      "const a = require('@moabualruz/rice-edit');",
      "const b = import('@moabualruz/rice-ui-web');",
      "import '@moabualruz/rice-ui-tokens/themes.css';",
      '// import "@moabualruz/not-a-real-import";',
      'const text = "import @moabualruz/not-a-real-import";',
    ].join('\n'),
  );
  const failures = checkBoundaries(root);
  assert.equal(failures.filter((failure) => failure.rule === 'product').length, 5);
  assert.equal(failures.filter((failure) => failure.rule === 'package-edge').length, 2);
  assert.equal(failures.find((failure) => failure.rule === 'product').line, 1);
  const result = spawnSync(process.execPath, [join(repository, 'scripts/check-boundaries.mjs'), root], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /packages\/core\/src\/bad.ts:1 \[product\]/);
});

test('negative control: web/native cannot import each other, including test-only source', (t) => {
  const { root, write, manifest } = fixture(t);
  manifest('web', { dependencies: { '@moabualruz/rice-ui-native': '0.5.0' } });
  write('packages/web/src/edge.test.ts', "import '@moabualruz/rice-ui-native';");
  write('packages/native/src/index.ts', "export type { Button } from '@moabualruz/rice-ui-web';");
  assert.equal(checkBoundaries(root).filter((failure) => failure.rule === 'package-edge').length, 3);
});

test('negative control: relative paths and tsconfig aliases cannot escape into apps, sibling repos or another package', (t) => {
  const { root, write } = fixture(t);
  write('apps/product/src/api.ts', 'export const value = 1;');
  write('packages/native/src/model.ts', 'export const value = 1;');
  write('packages/web/tsconfig.json', { compilerOptions: { moduleResolution: 'bundler', module: 'esnext', paths: { '@product/*': ['../../apps/product/src/*'] } } });
  write('packages/web/src/index.ts', "import { value } from '@product/api';\nimport '../../../apps/product/src/api';\nimport '../../native/src/model';\n");
  const failures = checkBoundaries(root);
  assert.equal(failures.filter((failure) => failure.rule === 'product').length, 2);
  assert.ok(hasRule(failures, 'source-link'));
});

test('negative control: a published name alias cannot redirect to a product', (t) => {
  const { root, write, manifest } = fixture(t);
  write('apps/product/package.json', { name: 'product' });
  write('apps/product/api.ts', 'export {};');
  manifest('web', { dependencies: { '@moabualruz/rice-ui-core': '0.5.0' } });
  write('packages/web/tsconfig.json', { compilerOptions: { moduleResolution: 'bundler', module: 'esnext', paths: { '@moabualruz/rice-ui-core': ['../../apps/product/api.ts'] } } });
  write('packages/web/src/index.ts', "import '@moabualruz/rice-ui-core';");
  assert.ok(hasRule(checkBoundaries(root), 'product'));
});

test('negative control: published package names cannot traverse into unpublished source', (t) => {
  const { root, write, manifest } = fixture(t);
  manifest('web', { dependencies: { '@moabualruz/rice-ui-core': '0.5.0' } });
  write('packages/web/src/index.ts', "import '@moabualruz/rice-ui-core/src/session';\nimport '@moabualruz/rice-ui-core/../web';\n");
  assert.equal(checkBoundaries(root).filter((failure) => failure.rule === 'source-link').length, 2);
});

test('negative control: core DOM imports, global references, type references and JSX are rejected', (t) => {
  const { root, write, manifest } = fixture(t);
  manifest('core', { dependencies: { 'react-dom': '19.2.3' } });
  write(
    'packages/core/src/dom.tsx',
    [
      "import 'react-dom/client';",
      'export const one = document.createElement("div");',
      'export const two = globalThis.window;',
      'export const three: HTMLElement | undefined = undefined;',
      'export const four = <div />;',
      'export const five = globalThis.location.href;',
      "export const six = globalThis['document'];",
    ].join('\n'),
  );
  const failures = checkBoundaries(root);
  for (const rule of ['platform', 'dom']) assert.ok(hasRule(failures, rule));
  for (const name of ['document', 'window', 'HTMLElement', 'location']) assert.ok(failures.some((failure) => failure.message.includes(`reference ${name}`)));
  assert.ok(failures.some((failure) => failure.line === 7 && failure.rule === 'dom'));
});

test('P1 regression: globalThis aliases and destructuring cannot hide DOM properties', (t) => {
  const { root, write } = fixture(t);
  for (const source of [
    'const browser = globalThis; export const element = browser.document.createElement("div");',
    'const { document } = globalThis; export const element = document.createElement("div");',
    'const { document: browserDocument } = globalThis; export const element = browserDocument.createElement("div");',
  ]) {
    write('packages/core/src/index.ts', source);
    assert.ok(hasRule(checkBoundaries(root), 'dom'), source);
  }
  write(
    'packages/core/src/index.ts',
    'const runtime = globalThis; const { fetch: request, crypto } = runtime; export const signal = new AbortController().signal; signal.addEventListener("abort", () => {}); export const get = request; export const subtle = crypto.subtle;',
  );
  assert.deepEqual(checkBoundaries(root), []);
});

test('P1 regression: public Rice aliases cannot resolve to unpublished same-owner source', (t) => {
  const { root, write, manifest } = fixture(t);
  manifest('core', { exports: { '.': './dist/index.js' } });
  manifest('web', { dependencies: { '@moabualruz/rice-ui-core': '0.5.0' } });
  write('packages/core/src/private.ts', 'export const secret = 1;');
  write('packages/web/tsconfig.json', { compilerOptions: { moduleResolution: 'bundler', module: 'esnext', paths: { '@moabualruz/rice-ui-core': ['../core/src/private.ts'] } } });
  write('packages/web/src/index.ts', "import { secret } from '@moabualruz/rice-ui-core'; export { secret };");
  assert.ok(hasRule(checkBoundaries(root), 'source-link'));
  manifest('core', { exports: { '.': './src/index.ts' } });
  write('packages/web/tsconfig.json', { compilerOptions: { moduleResolution: 'bundler', module: 'esnext', paths: { '@moabualruz/rice-ui-core': ['../core/src/index.ts'] } } });
  assert.deepEqual(checkBoundaries(root), []);
});

test('P1 regression: exported auxiliary source receives production headless checks', (t) => {
  const { root, write, manifest } = fixture(t);
  manifest('core', { exports: { '.': './dist/index.js', './dom': './dist/dom.spec.js' } });
  write('packages/core/tsconfig.build.json', {
    compilerOptions: { rootDir: 'src', outDir: 'dist', moduleResolution: 'bundler', module: 'esnext', target: 'es2022' },
    include: ['src'],
    exclude: ['src/**/*.test.ts'],
  });
  write('packages/core/src/dom.spec.ts', 'export const element = document.createElement("div");');
  const failures = checkBoundaries(root);
  assert.ok(failures.some((failure) => failure.file === 'packages/core/src/dom.spec.ts' && failure.rule === 'dom'));
  const result = spawnSync(process.execPath, [join(repository, 'scripts/check-boundaries.mjs'), root], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  manifest('core', { exports: { '.': './dist/index.js' } });
  assert.deepEqual(checkBoundaries(root), []);
});

test('negative control: all manifest scopes prohibit products, npm aliases and checkout links', (t) => {
  const { root, manifest } = fixture(t);
  manifest('core', { devDependencies: { harmless: 'npm:@moabualruz/rice-observe-api@1.0.0', 'react-dom': '19.2.3' }, dependencies: { dom: 'npm:react-dom@19.2.3' } });
  manifest('tokens', { dependencies: { '@moabualruz/rice-ui-core': '0.5.0', linked: 'file:../../apps/product' } });
  const failures = checkBoundaries(root);
  for (const rule of ['product', 'platform', 'package-edge', 'source-link']) assert.ok(hasRule(failures, rule));
});

test('negative control: symlinked source, unresolved aliases, computed imports and parser errors fail closed', (t) => {
  const { root, write } = fixture(t);
  const target = write('apps/product/hidden.ts', 'export {};');
  symlinkSync(target, join(root, 'packages/core/src/hidden.ts'));
  write('packages/core/src/bad.ts', "import '@alias/product';\nconst x = import(moduleName);\nconst malformed = ;\n");
  const failures = checkBoundaries(root);
  for (const rule of ['source-link', 'undeclared', 'computed-import', 'syntax']) assert.ok(hasRule(failures, rule));
});

test('shared JSON proof fixtures are allowed only for tests/stories, never runtime code', (t) => {
  const { root, write } = fixture(t);
  write('packages/core/test/fixtures/model.json', '{}');
  write('packages/web/src/model.stories.ts', "import fixture from '../../core/test/fixtures/model.json';\n");
  assert.deepEqual(checkBoundaries(root), []);
  write('packages/web/src/runtime.ts', "import '../../core/test/fixtures/model.json';\nimport './model.stories';\n");
  assert.equal(checkBoundaries(root).filter((failure) => failure.rule === 'source-link').length, 2);
});

test('negative control: editors source follows the role of its directory', (t) => {
  const { root, write, manifest } = fixture(t);
  manifest('editors', {
    exports: { '.': './dist/index.js', './contracts': './dist/contracts/index.js', './web': './dist/web/index.js' },
    dependencies: { '@moabualruz/rice-ui-core': '0.5.0' },
    peerDependencies: { 'react-native': '*', 'react-dom': '*' },
  });
  write('packages/editors/tsconfig.json', { compilerOptions: { moduleResolution: 'bundler', module: 'esnext', target: 'es2022', jsx: 'react-jsx' } });
  write('packages/editors/src/index.ts', "import '../src/web/view';\nexport {};\n");
  write(
    'packages/editors/src/web/view.tsx',
    "import 'react-dom';\nimport '@moabualruz/rice-ui-editors';\nimport type { P } from '@moabualruz/rice-ui-editors/contracts';\nexport const View = (_p: P) => <div />;\n",
  );
  // A renderer may name its contract through the package's own contracts subpath and take the headless root; no other self import is an edge.
  write('packages/editors/src/native/other.tsx', "import '@moabualruz/rice-ui-editors/web';\nexport {};\n");
  write('packages/editors/src/workflow/contract.ts', "import type { P } from '@moabualruz/rice-ui-editors/contracts';\nexport type Q = P;\n");
  write('packages/editors/src/native/view.tsx', "import '../web/view';\nexport {};\n");
  write('packages/editors/src/workflow/model.ts', "import 'react-native';\nexport const view = <div />;\n");
  const failures = checkBoundaries(root).map((f) => `${f.file}:${f.rule}`);
  assert.ok(failures.includes('packages/editors/src/index.ts:package-edge'), failures.join('\n'));
  assert.ok(failures.includes('packages/editors/src/native/view.tsx:package-edge'), failures.join('\n'));
  assert.ok(failures.includes('packages/editors/src/workflow/model.ts:platform'), failures.join('\n'));
  assert.ok(failures.includes('packages/editors/src/native/other.tsx:package-edge'), failures.join('\n'));
  assert.ok(failures.includes('packages/editors/src/workflow/contract.ts:package-edge'), failures.join('\n'));
  assert.ok(!failures.some((f) => f.startsWith('packages/editors/src/web/')), failures.join('\n'));
});
