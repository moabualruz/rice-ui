import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { COMPETITIVE_IDS, validateCompetitive } from './competitive.mjs';

const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const manifest = JSON.parse(readFileSync(join(root, 'packages/web/manifest/competitive.json'), 'utf8'));
const components = JSON.parse(readFileSync(join(root, 'packages/web/src/manifest/components.json'), 'utf8'));
const clone = (value) => structuredClone(value);

test('the committed competitive contract has every stable row and resolves all carriers', () => {
  const result = validateCompetitive(root);
  assert.deepEqual(
    manifest.items.map((item) => item.id),
    COMPETITIVE_IDS,
  );
  assert.equal(result.items, 27);
  assert.ok(result.carriers > 0);
});

test('CB-07 and CB-08 are explicit no-UI decisions', () => {
  for (const id of ['CB-07', 'CB-08']) {
    const item = manifest.items.find((candidate) => candidate.id === id);
    assert.equal(item.ui.status, 'none');
    assert.equal(item.ui.carriers.length, 0);
    assert.ok(item.ui.reason.length >= 20);
  }
});

test('a carrier naming a component that is not in the component manifest fails CI', () => {
  const broken = clone(manifest);
  broken.items[0].ui.carriers[0].component = 'MissingCarrier';
  assert.throws(() => validateCompetitive(root, { manifest: broken, components }), /CB-01: missing carrier/);
});

test('the schema rejects a no-UI row with a carrier or a missing reason', () => {
  const withCarrier = clone(manifest);
  withCarrier.items[6].ui.carriers = [clone(manifest.items[0].ui.carriers[0])];
  assert.throws(() => validateCompetitive(root, { manifest: withCarrier, components }), /must NOT have more than 0 items|must be false/);

  const withoutReason = clone(manifest);
  delete withoutReason.items[7].ui.reason;
  assert.throws(() => validateCompetitive(root, { manifest: withoutReason, components }), /must have required property 'reason'/);
});

test('a web carrier cannot claim native or a partial platform set', () => {
  const broken = clone(manifest);
  broken.items[0].ui.carriers[0].platforms = ['web'];
  assert.throws(() => validateCompetitive(root, { manifest: broken, components }), /must be equal to constant/);
});
