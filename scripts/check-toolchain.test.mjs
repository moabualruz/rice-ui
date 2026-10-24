// Tests for scripts/check-toolchain.mjs (node --test scripts/).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkToolchain, loadCheckout, RECIPE_PATH, recipeDiff, TOOLCHAIN } from './check-toolchain.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const script = fileURLToPath(new URL('./check-toolchain.mjs', import.meta.url));

const RECIPE = `import type { StorybookConfig } from '@storybook/react-vite';
import stylex from '@stylexjs/unplugin';

// A comment that a product may reword.
const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-a11y'],
  viteFinal: async (cfg) => {
    cfg.build = { ...cfg.build, cssCodeSplit: false };
    return cfg;
  },
};
export default config;
`;

const lockEntry = (version, extra = {}) => ({ version, ...extra });
const okLock = () => ({
  packages: {
    'node_modules/vite': lockEntry('8.3.4'),
    'node_modules/vitest': lockEntry(TOOLCHAIN.vitest, { peerDependencies: { vite: '^6.4.0 || ^7.0.0 || ^8.0.0' } }),
    'node_modules/@vitest/coverage-v8': lockEntry(TOOLCHAIN['@vitest/coverage-v8'], { peerDependencies: { vitest: TOOLCHAIN.vitest } }),
    'packages/web/node_modules/@testing-library/react': lockEntry(TOOLCHAIN['@testing-library/react']),
  },
});
const okInput = () => ({
  rootPackage: { devDependencies: { typescript: '^5.9.3' } },
  workspaces: [
    { path: 'packages/web', package: { devDependencies: { ...TOOLCHAIN, vite: '^8.3.3' } } },
    { path: 'packages/tokens', package: { devDependencies: { vitest: TOOLCHAIN.vitest } } },
  ],
  lock: okLock(),
  recipe: RECIPE,
});
const run = (change) => checkToolchain({ ...okInput(), ...change }).errors;

test('the checkout pins the toolchain the consuming products use', () => {
  assert.deepEqual(checkToolchain(loadCheckout(root)).errors, []);
});

test('an exact, consistent set passes', () => {
  assert.deepEqual(run({}), []);
});

for (const [spec, vulnerableVersion] of [
  ['8.3.0', '8.3.0'],
  ['8.3.1', '8.3.1'],
  ['8.3.2', '8.3.2'],
  ['^8.3.0', '8.3.2'],
  ['>=8.3.0 <8.3.2', '8.3.1'],
  ['8.3.0 || ^8.3.3', '8.3.0'],
  ['8.3.0 - 8.3.1', '8.3.1'],
  ['>= 8.3.0 < 8.3.2', '8.3.1'],
  ['8.3.3 - 8.3.5', undefined],
  ['>= 8.3.3 < 9.0.0', undefined],
  ['8.3.3', undefined],
  ['^8.3.3', undefined],
  ['>=8.3.3', undefined],
  ['<8.3.0', undefined],
  ['<8.3.0 || >=8.3.3', undefined],
]) {
  test(`a direct vite spec "${spec}" ${vulnerableVersion ? `fails on ${vulnerableVersion}` : 'passes'}`, () => {
    for (const path of ['(root)', 'packages/web']) {
      for (const field of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
        const input = okInput();
        const pkg = path === '(root)' ? input.rootPackage : input.workspaces[0].package;
        pkg[field] = { ...pkg[field], vite: spec };
        const expected = vulnerableVersion ? [`${path}: ${field}.vite admits vulnerable version ${vulnerableVersion}`] : [];
        assert.deepEqual(checkToolchain(input).errors, expected, `${path}: ${field}.vite is "${spec}"`);
      }
    }
  });
}

test('a direct vite spec with unsupported syntax fails closed', () => {
  for (const spec of ['npm:vite@8.3.2', 'workspace:*', 'garbage || ^8.3.3', '>=8.3.3 garbage', '>=8.3.3 <v9.0.0', '>=8.3.3 latest', '>=8.3.3-.']) {
    const input = okInput();
    input.workspaces[0].package.devDependencies.vite = spec;
    assert.deepEqual(checkToolchain(input).errors, [`packages/web: devDependencies.vite cannot be checked for vulnerable versions: "${spec}"`]);
  }
});

for (const version of ['8.3.0', '8.3.1', '8.3.2']) {
  test(`a locked vulnerable vite ${version} fails`, () => {
    for (const path of ['node_modules/vite', 'packages/web/node_modules/vite']) {
      const lock = okLock();
      lock.packages[path] = lockEntry(version);
      assert.deepEqual(run({ lock }), [`lockfile ${path} resolves vulnerable vite ${version}`]);
    }
  });
}

test('a range or another version in any workspace dependency field fails and names the workspace', () => {
  const input = okInput();
  input.workspaces[1].package.devDependencies.vitest = '^4.1.11';
  input.workspaces[0].package.devDependencies['@vitest/coverage-v8'] = '5.0.2';
  const errors = checkToolchain(input).errors;
  assert.equal(errors.length, 2);
  assert.match(errors.join('\n'), /packages\/tokens: devDependencies\.vitest is "\^4\.1\.11"/);
  assert.match(errors.join('\n'), /packages\/web: devDependencies\.@vitest\/coverage-v8 is "5\.0\.2"/);
});

test('a lockfile copy resolved to another version fails, including a nested copy', () => {
  const lock = okLock();
  lock.packages['packages/core/node_modules/@testing-library/react'] = lockEntry('16.1.0');
  lock.packages['node_modules/vitest/node_modules/vitest'] = lockEntry('4.1.11');
  const errors = run({ lock });
  assert.equal(errors.length, 2);
  assert.match(errors.join('\n'), /packages\/core\/node_modules\/@testing-library\/react resolves @testing-library\/react 16\.1\.0/);
  assert.match(errors.join('\n'), /node_modules\/vitest\/node_modules\/vitest resolves vitest 4\.1\.11/);
});

test('a locked vite outside the vitest peer range fails', () => {
  const lock = okLock();
  lock.packages['node_modules/vite'] = lockEntry('5.4.0');
  assert.match(run({ lock }).join('\n'), /needs vite \^6\.4\.0 \|\| \^7\.0\.0 \|\| \^8\.0\.0; the lockfile resolves vite 5\.4\.0/);
});

test('a coverage provider that wants another vitest fails', () => {
  const lock = okLock();
  lock.packages['node_modules/@vitest/coverage-v8'].peerDependencies.vitest = '5.0.2';
  assert.match(run({ lock }).join('\n'), /@vitest\/coverage-v8 needs vitest 5\.0\.2/);
});

test('a recipe that splits CSS fails with the reason', () => {
  const errors = run({ recipe: RECIPE.replace('cssCodeSplit: false', 'cssCodeSplit: true') });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /cssCodeSplit to false/);
});

test('a missing recipe fails', () => {
  assert.match(run({ recipe: undefined }).join('\n'), /main\.ts is missing/);
});

test('a product that changes only its stories glob and comments matches the recipe', () => {
  const product = RECIPE.replace("'../src/**/*.stories.@(ts|tsx)'", "'../stories/**/*.stories.@(ts|tsx)'").replace('A comment that a product may reword.', 'Reworded.');
  assert.deepEqual(recipeDiff(RECIPE, product), []);
});

test('a product that adds a second stories glob entry still matches when it stays on the one line', () => {
  const product = RECIPE.replace("'../src/**/*.stories.@(ts|tsx)'", "'../stories/**/*.stories.ts', '../more/**/*.stories.tsx'");
  assert.deepEqual(recipeDiff(RECIPE, product), []);
});

test('a product that drops the single-stylesheet override fails (the Observe finding)', () => {
  const product = RECIPE.replace('    cfg.build = { ...cfg.build, cssCodeSplit: false };\n', '');
  const errors = recipeDiff(RECIPE, product);
  assert.ok(
    errors.some((error) => /recipe line missing from the product: cfg\.build = \{ \.\.\.cfg\.build, cssCodeSplit: false \};/.test(error)),
    errors.join('\n'),
  );
});

test('a product that adds its own override fails', () => {
  const product = RECIPE.replace('    return cfg;', '    cfg.base = "/x/";\n    return cfg;');
  assert.ok(recipeDiff(RECIPE, product).some((error) => /product line not in the recipe: cfg\.base/.test(error)));
});

test('a product with a multi-line or duplicated stories entry is rejected', () => {
  const split = RECIPE.replace("  stories: ['../src/**/*.stories.@(ts|tsx)'],", "  stories: [\n    '../src/**/*.stories.@(ts|tsx)',\n  ],");
  assert.match(recipeDiff(RECIPE, split).join('\n'), /product main file needs exactly one single-line/);
  const twice = RECIPE.replace('  addons:', "  stories: ['../b/**'],\n  addons:");
  assert.match(recipeDiff(RECIPE, twice).join('\n'), /product main file needs exactly one single-line/);
});

test('the CLI passes on this checkout and compares a product file with the recipe', () => {
  const here = spawnSync(process.execPath, [script, '--root', root], { encoding: 'utf8' });
  assert.equal(here.status, 0, here.stderr);
  assert.match(here.stdout, /check-toolchain: ok \(vitest 5\.0\.3/);
  const recipe = readFileSync(join(root, RECIPE_PATH), 'utf8');
  const dir = mkdtempSync(join(tmpdir(), 'rice-ui-recipe-'));
  try {
    const good = join(dir, 'good.ts');
    const bad = join(dir, 'bad.ts');
    writeFileSync(good, recipe.replace(/stories: \[[^\]]*\]/, "stories: ['../stories/**/*.stories.@(ts|tsx)']"));
    writeFileSync(bad, recipe.replace('cssCodeSplit: false', 'cssCodeSplit: true'));
    assert.equal(spawnSync(process.execPath, [script, '--root', root, '--recipe', good], { encoding: 'utf8' }).status, 0);
    const failed = spawnSync(process.execPath, [script, '--root', root, '--recipe', bad], { encoding: 'utf8' });
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /product line not in the recipe: cfg\.build = \{ \.\.\.cfg\.build, cssCodeSplit: true \}/);
    assert.equal(spawnSync(process.execPath, [script, '--root', root, '--recipe', join(dir, 'absent.ts')], { encoding: 'utf8' }).status, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
