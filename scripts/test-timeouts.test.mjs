import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseTestTimeout, testTimeout, testTimeouts, testWorkers } from './test-timeouts.ts';

test('shared test and hook budgets use a bounded configurable timeout', () => {
  for (const value of [undefined, '', ' ', 'invalid', 'Infinity']) assert.equal(parseTestTimeout(value), 30_000);
  for (const value of ['0', '-1', '500']) assert.equal(parseTestTimeout(value), 1_000);
  assert.equal(parseTestTimeout('45000'), 45_000);
  assert.equal(parseTestTimeout('999999'), 300_000);
  assert.deepEqual(testTimeouts, { testTimeout, hookTimeout: testTimeout, env: { RICE_UI_TEST_TIMEOUT_MS: String(testTimeout) } });
});

test('vitest suites use worker threads, capped at 2 on CI', () => {
  assert.deepEqual(testWorkers({ CI: 'true' }), { pool: 'threads', maxWorkers: 2 });
  assert.deepEqual(testWorkers({}), { pool: 'threads', maxWorkers: undefined });
});
