// Tests for scripts/check-pins.mjs with fixture lockfiles (node --test scripts/).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkPins, satisfies } from './check-pins.mjs';

const fixture = (name) => JSON.parse(readFileSync(fileURLToPath(new URL(`./fixtures/pins/${name}`, import.meta.url)), 'utf8'));
const base = () => ({
  rootPackage: fixture('root-package.json'),
  lock: fixture('ok.lock.json'),
  ls: fixture('ok.ls.json'),
  bundled: fixture('bundled.json'),
  reactNativePackage: fixture('react-native-package.json'),
  workspaces: [],
});
const run = (overrides) => checkPins({ ...base(), ...overrides });

test('an exact, consistent set passes with no errors and no warnings', () => {
  const result = run({});
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
  assert.equal(result.pins['react-native'], '0.86.3');
});

test('a second react-native (the 0.87.1 case from the prototype) fails and names the package that pulled it', () => {
  const { errors } = run({ lock: fixture('second-react-native.lock.json'), ls: fixture('second-react-native.ls.json') });
  assert.ok(
    errors.some((e) => e.startsWith('lockfile: 2 copies of react-native') && e.includes('some-rn-lib')),
    errors.join('\n'),
  );
  assert.ok(
    errors.some((e) => e.includes('0.87.1') && e.includes('differs from the Expo SDK pin 0.86.3')),
    errors.join('\n'),
  );
  assert.ok(
    errors.some((e) => e.startsWith('npm ls: 2 distinct installs of react-native') && e.includes('some-rn-lib')),
    errors.join('\n'),
  );
});

test('react 19.3.0 fails against the SDK pin', () => {
  const { errors } = run({ lock: fixture('react-193.lock.json') });
  assert.ok(
    errors.some((e) => e.includes('react 19.3.0') && e.includes('Expo SDK pin 19.2.3')),
    errors.join('\n'),
  );
});

test('root overrides must be exact and equal to the SDK pins', () => {
  for (const [value, text] of [
    ['^19.2.3', 'not an exact version'],
    ['latest', 'not an exact version'],
    ['19.3.0', 'the installed Expo SDK pins 19.2.3'],
  ]) {
    const rootPackage = { ...base().rootPackage, overrides: { ...base().rootPackage.overrides, react: value } };
    const { errors } = run({ rootPackage });
    assert.ok(
      errors.some((e) => e.includes(text) && e.includes('react')),
      `${value}: ${errors.join('\n')}`,
    );
  }
  const { errors } = run({ rootPackage: { name: 'x' } });
  assert.equal(errors.filter((e) => e.includes('is not pinned')).length, 3);
});

test('an SDK-bound pin (FlashList) that drifted from the SDK data fails', () => {
  const { errors } = run({ lock: fixture('flash-list-drift.lock.json') });
  assert.ok(
    errors.some((e) => e.includes('@shopify/flash-list 2.3.3') && e.includes('pin 2.0.2')),
    errors.join('\n'),
  );
});

test('react must satisfy the react-native peer range', () => {
  const { errors } = run({ reactNativePackage: { peerDependencies: { react: '^19.3.0' } } });
  assert.ok(
    errors.some((e) => e.includes('react-native peer range')),
    errors.join('\n'),
  );
});

test('a workspace peer range that is unconstrained or excludes the pin fails; an open upper bound warns', () => {
  const workspaces = [
    { name: 'a', package: { peerDependencies: { react: '*', 'react-native': '>=0.86.0' } } },
    { name: 'b', package: { peerDependencies: { react: '^18.0.0', 'react-dom': '^19.2.0' } } },
    { name: 'c', package: { peerDependencies: { react: '^19.2.0', 'react-native': '0.86.x' } } },
  ];
  const { errors, warnings } = run({ workspaces });
  assert.ok(errors.some((e) => e.startsWith('a: peer react "*" is unconstrained')));
  assert.ok(errors.some((e) => e.startsWith('b: peer react "^18.0.0" excludes the pinned 19.2.3')));
  assert.equal(errors.filter((e) => e.startsWith('c:')).length, 0);
  assert.equal(errors.filter((e) => e.startsWith('b: peer react-dom')).length, 0);
  assert.ok(warnings.some((w) => w.startsWith('a: peer react-native ">=0.86.0" has no upper bound')));
});

test('workspace dependencies on the pinned packages must match the SDK', () => {
  const workspaces = [
    { name: 'app', package: { dependencies: { react: '19.3.0', 'react-native': '^0.86.3', '@shopify/flash-list': '2.3.3', 'react-native-svg': '15.15.4' } } },
    { name: 'lib', package: { devDependencies: { react: '^19.2.3', 'react-native': '^0.87.0' } } },
  ];
  const { errors } = run({ workspaces });
  assert.ok(errors.some((e) => e.startsWith('app: dependencies.react is 19.3.0')));
  assert.ok(errors.some((e) => e.startsWith('app: dependencies.react-native "^0.86.3" is not an exact version')));
  assert.ok(errors.some((e) => e.startsWith('app: dependencies.@shopify/flash-list is 2.3.3')));
  assert.ok(errors.some((e) => e.startsWith('lib: devDependencies.react-native "^0.87.0" excludes')));
  assert.equal(errors.filter((e) => e.startsWith('lib: devDependencies.react ')).length, 0);
});

test('missing SDK data and unresolved packages are reported', () => {
  const { errors } = run({ bundled: {}, lock: { packages: {} } });
  assert.ok(errors.some((e) => e.includes('has no entry for react-native')));
  assert.ok(errors.some((e) => e.includes('lockfile: react is not resolved')));
});

test('satisfies handles the range forms the repository uses', () => {
  const yes = [
    ['19.2.3', '^19.2.0'],
    ['19.2.3', '19.2.3'],
    ['0.86.3', '0.86.x'],
    ['0.86.3', '>=0.86.0'],
    ['0.86.3', '~0.86.0'],
    ['19.2.3', '^19.2.0 || ^20.0.0'],
    ['1.2.3', '*'],
    ['19.2.3', '>=19 <20'],
    ['0.86.3', '^0.86.0'],
  ];
  const no = [
    ['19.3.0', '19.2.3'],
    ['19.2.3', '^19.3.0'],
    ['0.87.1', '0.86.x'],
    ['0.87.1', '~0.86.0'],
    ['20.0.0', '^19.2.0'],
    ['19.2.3', '>=20'],
    ['0.87.1', '^0.86.0'],
    ['1.0.0', 'garbage'],
    ['nope', '*'],
  ];
  for (const [v, r] of yes) assert.equal(satisfies(v, r), true, `${v} should satisfy ${r}`);
  for (const [v, r] of no) assert.equal(satisfies(v, r), false, `${v} should not satisfy ${r}`);
});

test('range membership distinguishes unsupported syntax when requested', () => {
  for (const range of ['garbage', 'npm:vite@8.3.2', '>=8.3.3 || garbage', '>=8.3.3 garbage', '>=8.3.3 <v9.0.0', '>=8.3.3 latest', '>=8.3.3-.']) {
    assert.equal(satisfies('8.3.2', range, { unknown: null }), null, range);
    assert.equal(satisfies('8.3.2', range), false, range);
  }
  assert.equal(satisfies('8.3.2', '>=8.3.0 || garbage', { unknown: null }), true);
  assert.equal(satisfies('8.3.2', '>=8.3.3', { unknown: null }), false);
});

test('the CLI passes on this checkout and exits 2 when the checkout cannot be read', () => {
  const script = fileURLToPath(new URL('./check-pins.mjs', import.meta.url));
  const here = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(here.status, 0, here.stderr);
  assert.match(here.stdout, /check-pins: ok \(react 19\.2\.3/);
  const missing = spawnSync(process.execPath, [script, '--root', '/nonexistent-rice-ui-checkout'], { encoding: 'utf8' });
  assert.equal(missing.status, 2);
});

test('a community slider that differs from the Expo SDK data fails', () => {
  const { errors } = run({ lock: fixture('slider-drift.lock.json') });
  assert.ok(
    errors.some((e) => e.includes('@react-native-community/slider 5.3.0') && e.includes('pin 5.2.0')),
    errors.join('\n'),
  );
});
