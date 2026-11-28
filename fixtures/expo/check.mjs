// Release Metro bundles for iOS and Android from the packed native and tokens tarballs. `expo export` runs Metro in
// production mode and compiles to Hermes bytecode; the check asserts both bundles exist and hold strings that only
// the packages' compiled output contains.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const exported = spawnSync('npx', ['expo', 'export', '--platform', 'ios', '--platform', 'android', '--output-dir', 'dist'], {
  encoding: 'utf8',
  env: { ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1' },
});
console.log(
  `${exported.stdout}${exported.stderr}`
    .split('\n')
    .filter((l) => /bundles|Bundled|Exported|\.hbc/.test(l))
    .join('\n'),
);
assert.equal(exported.status, 0, `expo export failed:\n${exported.stdout}\n${exported.stderr}`);
for (const platform of ['ios', 'android']) {
  const dir = join('dist', '_expo', 'static', 'js', platform);
  const bundles = readdirSync(dir).filter((f) => f.endsWith('.hbc'));
  assert.equal(bundles.length, 1, `${platform}: expected one Hermes bundle in ${dir}`);
  const file = join(dir, bundles[0]);
  const size = statSync(file).size;
  assert.ok(size > 100_000, `${platform}: bundle is only ${size} bytes`);
  const text = readFileSync(file).toString('latin1');
  // Strings from the compiled packages: the DataTable collection props and the token theme names.
  for (const needle of ['accessibilityCollectionItem', 'Sorts the table by this column', 'observatory']) assert.ok(text.includes(needle), `${platform}: bundle lacks "${needle}"`);
  console.log(`expo fixture: ${platform} Hermes bundle ${bundles[0]} (${size} bytes) holds the packages' code`);
}
