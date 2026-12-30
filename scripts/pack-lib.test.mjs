import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { checkFileList, consumerInstallArgs, globToRegExp, portableSbom, redactRegistry, styleSheetProblems } from './pack-lib.mjs';

const allow = JSON.parse(readFileSync(new URL('./pack-allowlist.json', import.meta.url), 'utf8'));
const web = allow['@moabualruz/rice-ui-web'];
const good = [
  'package.json',
  'LICENSE',
  'NOTICE',
  'THIRD-PARTY-LICENSES.txt',
  'dist/index.js',
  'dist/assets/stylex.css',
  'dist/types/index.d.ts',
  'dist/types/ui/Button.d.ts',
  'scripts/serve-static.mjs',
  'scripts/catalog-checks.mjs',
  'scripts/catalog-checks.d.mts',
  'src/manifest/components.json',
  'src/ui/media.stylex.ts',
];

test('glob: * stays inside a segment, ** crosses segments', () => {
  assert.ok(globToRegExp('dist/*.js').test('dist/a.js'));
  assert.ok(!globToRegExp('dist/*.js').test('dist/x/a.js'));
  assert.ok(globToRegExp('dist/types/**/*.d.ts').test('dist/types/ui/Button.d.ts'));
  assert.ok(globToRegExp('dist/types/**/*.d.ts').test('dist/types/index.d.ts'));
  assert.ok(!globToRegExp('dist/*.js').test('dist/a.jsx'));
  assert.ok(globToRegExp('a.b').test('a.b') && !globToRegExp('a.b').test('axb'));
});

test('an acceptable file list has no problems', () => {
  assert.deepEqual(checkFileList('web', good, web), []);
});

test('negative control: files that must never ship are flagged', () => {
  for (const extra of [
    'src/ui/Button.test.tsx',
    'dist/index.js.map',
    '.env',
    'docs/prototype-evidence/web-button.png',
    'e2e/catalog-a11y.spec.ts',
    'storybook-static/index.html',
  ]) {
    const problems = checkFileList('web', [...good, extra], web);
    assert.equal(problems.length, 1, extra);
    assert.match(problems[0], new RegExp(`unexpected file in the tarball: ${extra.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  }
});

test('a missing required file (NOTICE, the third-party manifest) is flagged', () => {
  const problems = checkFileList(
    'web',
    good.filter((f) => f !== 'NOTICE' && f !== 'THIRD-PARTY-LICENSES.txt'),
    web,
  );
  assert.deepEqual(problems, ['web: required file missing from the tarball: NOTICE', 'web: required file missing from the tarball: THIRD-PARTY-LICENSES.txt']);
});

test('the consumer media source export is required in the tarball', () => {
  assert.deepEqual(
    checkFileList(
      'web',
      good.filter((file) => file !== 'src/ui/media.stylex.ts'),
      web,
    ),
    ['web: required file missing from the tarball: src/ui/media.stylex.ts'],
  );
});

test('the shared catalog checks are required in the tarball', () => {
  assert.deepEqual(
    checkFileList(
      'web',
      good.filter((file) => file !== 'scripts/catalog-checks.mjs' && file !== 'scripts/catalog-checks.d.mts'),
      web,
    ),
    ['web: required file missing from the tarball: scripts/catalog-checks.mjs', 'web: required file missing from the tarball: scripts/catalog-checks.d.mts'],
  );
});

test('a package without an allow-list entry fails closed', () => {
  assert.deepEqual(checkFileList('x', good, undefined), ['x: no entry in the allow-list']);
});

test('extractJson finds the JSON in npm output that has script banners around it', async () => {
  const { extractJson, packEntries } = await import('./pack-lib.mjs');
  const json = JSON.stringify({ a: { name: 'a', filename: 'a.tgz', files: [{ path: 'x}"' }] } });
  assert.deepEqual(extractJson(`third-party-licenses: a\n${json}\n> a@1 postpack\n> node x [ok]\n`), { a: { name: 'a', filename: 'a.tgz', files: [{ path: 'x}"' }] } });
  assert.deepEqual(extractJson('[{"name":"b"}] trailing'), [{ name: 'b' }]);
  assert.equal(extractJson('no json here'), undefined);
  assert.equal(extractJson('{"unterminated": '), undefined);
  assert.deepEqual([...packEntries({ k: { name: 'a' } }).keys()], ['a']);
  assert.deepEqual([...packEntries([{ name: 'b' }, { name: 'c' }]).keys()], ['b', 'c']);
});

test('consumer installs pass the host-replacement mode on the command line, so an inherited npm_config_replace_registry_host cannot outrank the fixture .npmrc', () => {
  assert.deepEqual(consumerInstallArgs(), ['--replace-registry-host=npmjs']);
  const registry = 'http://192.0.2.10:8081/repository/npm-group/';
  assert.deepEqual(consumerInstallArgs(registry), ['--replace-registry-host=always', `--registry=${registry}`, `--@moabualruz:registry=${registry}`]);
});

test('a registry address is redacted, whole URL and bare host, from text that travels with the tarballs', () => {
  const registry = 'http://192.0.2.10:8081/repository/npm-hosted/';
  const line = `Publishing to ${registry} with tag latest (dry-run); mirror 192.0.2.10:8081 ok`;
  assert.equal(redactRegistry(line, registry), 'Publishing to <RICE_UI_PUBLISH_REGISTRY> with tag latest (dry-run); mirror <RICE_UI_PUBLISH_REGISTRY> ok');
  assert.equal(redactRegistry(line, ''), line);
  assert.equal(redactRegistry(null, registry), null);
});

test('the SBOM names a vendored archive by its path in the repository and refuses every other local path', () => {
  const sbom = (url) => ({ components: [{ externalReferences: [{ url }] }] });
  for (const root of ['/Users/someone/rice-ui', '/srv/gh-runners/s9/_work/rice-ui/rice-ui']) {
    const url = (value) => JSON.parse(portableSbom(sbom(value), root)).components[0].externalReferences[0].url;
    assert.equal(url(`file:${root}/vendor/a.tgz`), 'file:vendor/a.tgz');
    assert.equal(url('https://example.org/profile:1/a.tgz'), 'https://example.org/profile:1/a.tgz');
    const local = [
      'file:/srv/gh-runners/s9/_work/_temp/a.tgz',
      'file:/var/tmp/x/a.tgz',
      'file:/root/.npm/a.tgz',
      'file:///srv/x/a.tgz',
      'file:C:\\Users\\x\\a.tgz',
      'file:../a.tgz',
      'file:vendor/../../a.tgz',
      `file:${root}/packages/a.tgz`,
      `${root}/vendor/a.tgz`,
      '/home/someone/a.tgz',
    ];
    for (const value of local) assert.throws(() => url(value), /local path/, value);
  }
});

test('a style sheet keeps its class and layer names apart from those of a product', () => {
  const kit = { prefix: 'rui', layer: 'rice-ui' };
  const css = '@layer rice-ui-1, rice-ui-2;\n@layer rice-ui-2 {\n.rui1abc{opacity:.5}.rui2def:hover{color:red}\n@media (width>=900px){.rui3ghi.rui3ghi{margin:0}}\n}';
  assert.deepEqual(styleSheetProblems('web', css, kit), []);
  assert.match(styleSheetProblems('web', css.replace('.rui2def', '.x2def'), kit).join(), /without the prefix rui: x2def/);
  assert.match(styleSheetProblems('web', css.replaceAll('rice-ui-', 'rice-ui.priority'), kit).join(), /layers outside rice-ui: rice-ui\.priority1, rice-ui\.priority2/);
  assert.match(styleSheetProblems('web', '', kit).join(), /no class of its own/);
});
