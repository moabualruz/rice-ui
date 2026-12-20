import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogShards, plannerEnvironment } from './catalog-shards.mjs';

const enumeration = (files, engine = 'chromium') => {
  const lines = Object.entries(files).flatMap(([file, count]) => Array.from({ length: count }, (_, index) => `[${engine}] › ${file}:${index + 1}:1 › test ${index + 1}`));
  return `${lines.join('\n')}\nTotal: ${lines.length} tests in ${Object.keys(files).length} files\n`;
};
test('every costly story spec is evenly dealt and no native test is lost or duplicated', () => {
  const files = {
    'catalog-a11y.spec.ts': 57,
    'hover-contrast.spec.ts': 6,
    'reflow.spec.ts': 13,
    'modes-all-stories.spec.ts': 13,
    'target-size.spec.ts': 7,
    'keyboard.spec.ts': 18,
    'charts.spec.ts': 6,
  };
  const input = enumeration(files);
  const plan = catalogShards(input, 3, 'chromium');
  const all = plan.shards.flat();
  assert.equal(
    all.length,
    Object.values(files).reduce((sum, count) => sum + count, 0),
  );
  assert.equal(new Set(all).size, all.length);
  for (const file of Object.keys(files)) {
    const counts = plan.shards.map((shard) => shard.filter((line) => line.includes(` › ${file}:`)).length);
    assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, `${file} ${counts}`);
  }
  const counts = plan.shards.map((shard) => shard.length);
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 1);
  assert.deepEqual(plan, catalogShards(input, 3, 'chromium'));
});
test('the selected engine is required and only its native tests are partitioned', () => {
  const input = enumeration({ 'one.spec.ts': 3 }, 'webkit');
  const plan = catalogShards(input, 2, 'webkit');
  assert.equal(plan.count, 3);
  assert.deepEqual(plan.shards.flat().sort(), catalogShards(input, 2, 'webkit').shards.flat().sort());
  assert.throws(() => catalogShards(input, 2), /invalid-engine/);
  assert.throws(() => catalogShards(input, 2, 'chromium'), /invalid-native-test-list/);
  assert.throws(() => catalogShards(input, 2, 'safari'), /invalid-engine/);
});
test('malformed, duplicate or incomplete native enumeration refuses a partial gate', () => {
  const input = enumeration({ 'one.spec.ts': 3 });
  assert.throws(() => catalogShards(input, 0, 'chromium'), /invalid-shard-count/);
  assert.throws(() => catalogShards(input.replace('Total: 3', 'Total: 4'), 3, 'chromium'), /invalid-native-test-list/);
  assert.throws(() => catalogShards(input.replace('one.spec.ts:2:1 › test 2', 'one.spec.ts:1:1 › test 1'), 3, 'chromium'), /invalid-native-test-list/);
  assert.throws(() => catalogShards(input.replaceAll('one.spec.ts', 'one.ts'), 3, 'chromium'), /invalid-native-test-file/);
});

test('planner enables the requested Playwright engine even when the caller did not', () => {
  for (const engine of ['chromium', 'firefox', 'webkit']) {
    const env = plannerEnvironment(engine, { PATH: '/bin' });
    assert.equal(env.PW_ENGINES, engine);
    assert.equal(env.FORCE_COLOR, '0');
    assert.equal(env.PATH, '/bin');
  }
  assert.equal(plannerEnvironment('webkit', { PW_ENGINES: 'chromium' }).PW_ENGINES, 'webkit');
});

test('a story group that a spec repeats per width lands in a different shard each time', () => {
  const lines = ['320px', '768px', '1280px'].flatMap((width, at) => Array.from({ length: 48 }, (_, chunk) => `[chromium] › a.spec.ts:${at + 1}:1 › ${width} chunk ${chunk}`));
  const { shards } = catalogShards(`${lines.join('\n')}\nTotal: ${lines.length} tests in 1 file`, 16, 'chromium');
  for (const shard of shards) {
    assert.equal(shard.length, 9);
    assert.equal(new Set(shard.map((line) => line.match(/chunk \d+/)[0])).size, 9);
  }
});
