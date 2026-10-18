import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./third-party-licenses.mjs', import.meta.url));
const generated = ['LICENSE', 'NOTICE', 'THIRD-PARTY-LICENSES.txt'];

function checkLicense(t, metadata, accepted, name = 'license-fixture', version = '1.0.0') {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'rice-ui-license-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dependency = join(dir, 'node_modules', name);
  mkdirSync(dependency, { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'license-consumer', version: '1.0.0', dependencies: { [name]: version } }));
  writeFileSync(join(dependency, 'package.json'), JSON.stringify({ name, version, ...metadata }));
  const result = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status, accepted ? 0 : 1, result.stderr);
  for (const file of generated) assert.equal(existsSync(join(dir, file)), accepted, `${file}: ${result.stderr}`);
  if (accepted) {
    assert.ok(readFileSync(join(dir, 'THIRD-PARTY-LICENSES.txt'), 'utf8').includes(`${name} ${version}  `));
  } else {
    assert.match(result.stderr, /license .* is outside the allow-list/);
  }
}

for (const license of ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD', 'OFL-1.1', 'BlueOak-1.0.0', 'CC0-1.0', 'Unlicense']) {
  test(`allow-list retains ${license}`, (t) => checkLicense(t, { license }, true));
}

for (const [license, accepted] of [
  ['GPL-3.0-only', false],
  ['MIT AND GPL-3.0-only', false],
  ['GPL-3.0-only AND MIT', false],
  ['MIT OR GPL-3.0-only', true],
  ['GPL-3.0-only OR MIT', true],
  ['MIT AND Apache-2.0', true],
  ['(MIT OR GPL-3.0-only) AND Apache-2.0', true],
  ['MIT AND (ISC OR GPL-3.0-only)', true],
  ['((MIT OR ISC) AND (Apache-2.0 OR GPL-3.0-only))', true],
  ['(MIT OR ISC) AND (GPL-3.0-only OR AGPL-3.0-only)', false],
  ['MIT OR GPL-3.0-only AND AGPL-3.0-only', true],
  ['(MIT OR GPL-3.0-only) AND AGPL-3.0-only', false],
  ['(MIT AND GPL-3.0-only) OR ISC', true],
  ['MIT AND (GPL-3.0-only OR AGPL-3.0-only)', false],
  ['MIT WITH LLVM-exception', false],
  ['MIT WITH LLVM-exception AND ISC', false],
  ['MIT WITH LLVM-exception OR ISC', true],
  ['GPL-3.0-only WITH Classpath-exception-2.0', false],
  ['MIT+', false],
  ['MIT+ AND ISC', false],
  ['MIT+ OR ISC', true],
  ['', false],
  ['UNKNOWN', false],
  ['Unknown-1.0 OR MIT', false],
  ['MIT OR Unknown-1.0', false],
  ['LicenseRef-Unreviewed OR MIT', false],
  ['MIT OR DocumentRef-Unreviewed:LicenseRef-Unreviewed', false],
  ['(MIT OR GPL-3.0-only', false],
  ['MIT OR GPL-3.0-only)', false],
  ['MIT OR', false],
  ['MIT AND OR Apache-2.0', false],
  ['MIT OR (Apache-2.0 WITH Unknown-exception)', false],
  ['MIT WITH', false],
  ['MIT XOR Apache-2.0', false],
]) {
  test(`SPDX ${JSON.stringify(license)} is ${accepted ? 'accepted' : 'rejected'}`, (t) => checkLicense(t, { license }, accepted));
}

test('legacy license object retains its identifier', (t) => checkLicense(t, { license: { type: 'MIT' } }, true));
test('legacy license alternatives retain OR semantics', (t) => checkLicense(t, { licenses: [{ type: 'GPL-3.0-only' }, { type: 'MIT' }] }, true));
test('missing license fails closed', (t) => checkLicense(t, {}, false));
test('reviewed css-mediaquery metadata exception remains exact', (t) => checkLicense(t, { license: 'BSD' }, true, 'css-mediaquery', '0.1.2'));
test('unreviewed css-mediaquery version fails closed', (t) => checkLicense(t, { license: 'BSD' }, false, 'css-mediaquery', '0.1.3'));
