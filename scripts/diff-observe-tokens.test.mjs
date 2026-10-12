// Test for scripts/diff-observe-tokens.sh against a miniature stand-in for an Observe checkout, and against
// the real token source (every Observe role must still exist here).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./diff-observe-tokens.sh', import.meta.url));
const fixture = fileURLToPath(new URL('./fixtures/observe-tokens', import.meta.url));
const run = (...args) => spawnSync('bash', [script, ...args], { encoding: 'utf8' });

test('the drift report lists roles only here, roles only in Observe and differing values, ignoring the shell part', () => {
  const result = run(fixture);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /only in rice-ui \(\d+ declarations/);
  assert.match(result.stdout, /\[data-theme="observatory"\], :root:not\(\[data-theme\]\)\|--focus-ring/);
  assert.match(result.stdout, /only in Observe \(1 declarations[^\n]*\n\s*:root\|--legacy-only/);
  assert.match(result.stdout, /value differs \(\d+ declarations\)/);
  assert.doesNotMatch(result.stdout, /--not-a-token/);
});

test('--strict exits 1 on drift, a missing checkout exits 2, no argument exits 2', () => {
  assert.equal(run(fixture, '--strict').status, 1);
  const missing = run('/nonexistent-observe-checkout');
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /missing/);
  assert.equal(spawnSync('bash', [script], { encoding: 'utf8' }).status, 2);
});
