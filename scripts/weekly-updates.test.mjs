import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { TOOLCHAIN } from './check-toolchain.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const source = read('.github/workflows/weekly-updates.yml');
const [head, resolve, push] = source.split(/^ {2}(?:resolve|push):\n/m);

test('the job that runs foreign programs may only read', () => {
  assert.match(head, /^permissions: \{\}$/m);
  assert.match(resolve, /^ {4}permissions:\n {6}contents: read\n {6}pull-requests: read # .+\n {4}outputs:/m);
  assert.doesNotMatch(resolve, /: write|id-token|secrets\./);
});

test('the job that may write runs nothing but the judge', () => {
  assert.match(push, /^ {4}permissions:\n {6}contents: write\n {4}steps:/m);
  assert.doesNotMatch(push, /\bnpm\b|\bnpx\b|dep-updates\.mjs resolve|secrets\.|--force|\+HEAD/);
  const judge = push.indexOf('dep-updates.mjs check');
  const write = push.indexOf(' push "https://github.com/');
  assert.ok(judge > 0 && write > judge);
  assert.match(push, /env -u TOKEN node scripts\/dep-updates\.mjs check/);
  assert.match(push, /HEAD:refs\/heads\/deps\/weekly$/m);
});

test('no checkout leaves a credential behind, and only main starts it', () => {
  assert.equal(source.match(/actions\/checkout@/g)?.length, source.match(/persist-credentials: false/g)?.length);
  assert.match(resolve, /^ {4}if: github\.ref == 'refs\/heads\/main'$/m);
  assert.match(push, /^ {4}needs: resolve\n {4}if: needs\.resolve\.outputs\.changed == 'true'$/m);
  assert.doesNotMatch(source, /pull_request|issue_comment|workflow_run/);
});

test('the public log names no registry of ours', () => {
  assert.doesNotMatch(source, /self-hosted|vars\.|REGISTRY/);
});

test('no workflow that may write or knows a secret reads a cache', () => {
  // The jobs of ci.yml run foreign packages and share caches. They may only read, so a bad cache can reach no more than they can.
  let cached = 0;
  for (const file of readdirSync(new URL('../.github/workflows/', import.meta.url))) {
    const workflow = read(`.github/workflows/${file}`);
    const uses = /actions\/cache|^\s+cache(?:-[a-z-]+)?:/m.test(workflow);
    // Without this line actions/setup-node caches by itself, because package.json names npm as the package manager.
    const silent = workflow.match(/actions\/setup-node@/g)?.length !== workflow.match(/package-manager-cache: false/g)?.length;
    if (!uses && !silent) continue;
    cached += 1;
    assert.doesNotMatch(workflow, /: write|write-all|id-token|secrets\./, file);
    assert.match(workflow, /^permissions:/m, file);
  }
  assert.ok(cached > 0);
});

test('the copied tools are the ones that rice-agent vendor recorded', () => {
  const sums = read('.agent-dry/SHA256SUMS')
    .trim()
    .split('\n')
    .map((line) => line.split('  '));
  assert.ok(sums.some(([, file]) => file === 'scripts/dep-updates.mjs'));
  for (const [sum, file] of sums) {
    assert.equal(
      createHash('sha256')
        .update(readFileSync(new URL(`../${file}`, import.meta.url)))
        .digest('hex'),
      sum,
      file,
    );
  }
});

test('the toolchain shared with the products never comes with the weekly versions', () => {
  const alone = Object.keys(JSON.parse(read('package.json')).depUpdates.alone);
  for (const name of Object.keys(TOOLCHAIN)) assert.ok(alone.includes(name) || alone.includes(`${name.split('/')[0]}/*`), name);
});

test('a package that Expo names is left alone, by the tool or by the list', () => {
  const alone = Object.keys(JSON.parse(read('package.json')).depUpdates.alone);
  const named = Object.keys(JSON.parse(read('node_modules/expo/bundledNativeModules.json')));
  const manifests = ['apps', 'packages'].flatMap((dir) =>
    readdirSync(new URL(`../${dir}/`, import.meta.url)).flatMap((name) => {
      const file = `${dir}/${name}/package.json`;
      return existsSync(new URL(`../${file}`, import.meta.url)) ? [JSON.parse(read(file))] : [];
    }),
  );
  const used = new Set(manifests.flatMap((pkg) => Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })));
  // What scripts/dep-updates.mjs leaves out in every repository.
  const always = /^(?:react|react-dom|react-native(?:-.+)?|@react-native(?:-community)?\/.+|@shopify\/flash-list|expo(?:-.+)?|@expo\/.+|jest-expo)$/;
  const open = named.filter((name) => used.has(name) && !always.test(name) && !alone.includes(name));
  assert.ok(named.some((name) => used.has(name)));
  assert.deepEqual(open, []);
});
