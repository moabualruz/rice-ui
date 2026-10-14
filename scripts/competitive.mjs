#!/usr/bin/env node
// Validate the stable CB-01 through CB-27 competitive carrier contract.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const MANIFEST_PATH = 'packages/web/manifest/competitive.json';
export const SCHEMA_PATH = 'packages/web/manifest/competitive.schema.json';
export const COMPONENTS_PATH = 'packages/web/src/manifest/components.json';
export const COMPETITIVE_IDS = Array.from({ length: 27 }, (_, index) => `CB-${String(index + 1).padStart(2, '0')}`);

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const packagePlatforms = {
  '@moabualruz/rice-ui-web': ['web', 'tauri'],
  '@moabualruz/rice-ui-native': ['native'],
};

export function validateCompetitive(repository = root, { manifest, components } = {}) {
  const value = manifest ?? readJson(join(repository, MANIFEST_PATH));
  const schema = readJson(join(repository, SCHEMA_PATH));
  const componentManifest = components ?? readJson(join(repository, COMPONENTS_PATH));
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  const validate = ajv.compile(schema);
  assert.ok(validate(value), (validate.errors ?? []).map((error) => `${error.instancePath || '/'} ${error.message}`).join('; '));

  assert.deepEqual(
    value.items.map((item) => item.id),
    COMPETITIVE_IDS,
    'competitive IDs must be CB-01 through CB-27 in order',
  );
  const available = new Set(componentManifest.components.map((component) => `${component.package}:${component.name}`));
  for (const item of value.items) {
    const seen = new Set();
    for (const carrier of item.ui.carriers) {
      const key = `${carrier.package}:${carrier.component}`;
      assert.ok(available.has(key), `${item.id}: missing carrier ${key}`);
      assert.deepEqual(carrier.platforms, packagePlatforms[carrier.package], `${item.id}: ${key} has invalid platform set`);
      assert.ok(!seen.has(key), `${item.id}: duplicate carrier ${key}`);
      seen.add(key);
    }
  }
  return { items: value.items.length, carriers: value.items.reduce((count, item) => count + item.ui.carriers.length, 0) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assert.ok(process.argv.length === 3 && process.argv[2] === 'check', 'usage: competitive.mjs check');
    const result = validateCompetitive();
    console.log(`competitive: ok (${result.items} rows, ${result.carriers} carriers)`);
  } catch (error) {
    console.error(`competitive: ${error.message}`);
    process.exitCode = 1;
  }
}
