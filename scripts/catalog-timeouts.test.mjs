import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  catalogTimeouts,
  catalogWorkers,
  chunkTestTimeout,
  NETWORK_CHANGED,
  parseCatalogTimeout,
  retryStorySetup,
  STORY_SETUP_ATTEMPTS,
  storySetupDelay,
} from '../packages/web/e2e/timeouts.ts';

test('catalog budgets have load-tolerant defaults and bounded finite overrides', () => {
  assert.deepEqual(catalogTimeouts({}), { wait: 120_000, test: 300_000, global: 5_400_000, diagnostic: 1_000 });
  for (const value of [undefined, '', ' ', 'invalid', 'Infinity', 'NaN']) assert.equal(parseCatalogTimeout(value, 120_000), 120_000);
  for (const value of ['0', '-1', '1', '999']) assert.equal(parseCatalogTimeout(value, 120_000), 1_000);
  assert.equal(parseCatalogTimeout('150000.9', 120_000), 150_000);
  assert.equal(parseCatalogTimeout('9999999', 120_000), 600_000);
  assert.deepEqual(
    catalogTimeouts({
      RICE_UI_CATALOG_WAIT_MS: '150000',
      RICE_UI_CATALOG_TEST_TIMEOUT_MS: '450000',
      RICE_UI_CATALOG_GLOBAL_TIMEOUT_MS: '7200000',
      RICE_UI_CATALOG_DIAGNOSTIC_TIMEOUT_MS: '2000',
    }),
    { wait: 150_000, test: 450_000, global: 7_200_000, diagnostic: 2_000 },
  );
  assert.deepEqual(
    catalogTimeouts({
      RICE_UI_CATALOG_WAIT_MS: '999999999',
      RICE_UI_CATALOG_TEST_TIMEOUT_MS: '999999999',
      RICE_UI_CATALOG_GLOBAL_TIMEOUT_MS: '999999999',
      RICE_UI_CATALOG_DIAGNOSTIC_TIMEOUT_MS: '999999999',
    }),
    { wait: 600_000, test: 1_800_000, global: 21_600_000, diagnostic: 30_000 },
  );
  assert.deepEqual(
    catalogTimeouts({ RICE_UI_CATALOG_WAIT_MS: '1', RICE_UI_CATALOG_TEST_TIMEOUT_MS: '1', RICE_UI_CATALOG_GLOBAL_TIMEOUT_MS: '1', RICE_UI_CATALOG_DIAGNOSTIC_TIMEOUT_MS: '1' }),
    { wait: 1_000, test: 1_000, global: 1_000, diagnostic: 100 },
  );
  assert.deepEqual(catalogTimeouts({ RICE_UI_CATALOG_WAIT_MS: '600000', RICE_UI_CATALOG_TEST_TIMEOUT_MS: '1', RICE_UI_CATALOG_GLOBAL_TIMEOUT_MS: '1' }), {
    wait: 600_000,
    test: 600_000,
    global: 600_000,
    diagnostic: 1_000,
  });
});

test('chunk axe tests scale with story count inside the test-timeout envelope', () => {
  assert.equal(chunkTestTimeout(1), 540_000);
  assert.equal(chunkTestTimeout(23), 1_800_000);
  assert.equal(chunkTestTimeout(1, 6), 1_020_000);
  assert.equal(chunkTestTimeout(1, 2, { RICE_UI_CATALOG_WAIT_MS: '150000', RICE_UI_CATALOG_TEST_TIMEOUT_MS: '450000' }), 750_000);
});

test('a story setup is retried only after a network change, and only a bounded number of times', () => {
  const changed = [{ code: 'ERR_CONNECTION_RESET' }, { code: NETWORK_CHANGED }];
  assert.equal(retryStorySetup(changed, 1), true);
  assert.equal(retryStorySetup(changed, STORY_SETUP_ATTEMPTS - 1), true);
  assert.equal(retryStorySetup(changed, STORY_SETUP_ATTEMPTS), false);
  assert.equal(retryStorySetup([{ code: 'ERR_CONNECTION_REFUSED' }], 1), false);
  assert.equal(retryStorySetup([], 1), false);
  assert.deepEqual([1, 2, 3, 4, 5].map(storySetupDelay), [1_000, 2_000, 4_000, 8_000, 16_000]);
});

test('CI workers fit a hosted runner, and the engine shards fit their container memory cap', () => {
  assert.equal(catalogWorkers({}), undefined);
  assert.equal(catalogWorkers({ PW_ENGINES: 'firefox' }), undefined);
  assert.equal(catalogWorkers({ CI: '1' }), 4);
  assert.equal(catalogWorkers({ CI: '1', PW_ENGINES: 'chromium' }), 4);
  assert.equal(catalogWorkers({ CI: '1', PW_ENGINES: 'firefox' }), 3);
  assert.equal(catalogWorkers({ CI: '1', PW_ENGINES: 'webkit' }), 3);
  assert.equal(catalogWorkers({ CI: '1', PW_ENGINES: 'chromium,firefox' }), 3);
});
