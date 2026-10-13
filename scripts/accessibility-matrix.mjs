import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateReport } from './desktop-embedded-axe.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = 'packages/web/src/manifest/components.json';
const indexPath = 'docs/accessibility-evidence.json';
const outputPath = 'docs/accessibility-matrix.json';
const kinds = new Set(['axe', 'keyboard', 'screen-reader-focus', 'audit-only', 'build-launch', 'source-inspected']);
export const targets = [
  ...['WEB-chromium', 'WEB-firefox', 'WEB-webkit'].map((id) => ({
    id,
    platform: 'web',
  })),
  ...['MOB-ios-sim', 'MOB-ipados-sim', 'MOB-android-emu', 'MOB-android-amd64-emu'].map((id) => ({ id, platform: 'native' })),
  ...['DSK-macos-arm64', 'DSK-macos-amd64', 'DSK-linux-amd64', 'DSK-linux-arm64', 'DSK-windows-amd64', 'DSK-windows-arm64'].map((id) => ({ id, platform: 'tauri' })),
];

export function buildMatrix(manifest, index, repository = root) {
  assert.equal(index.schemaVersion, 1, 'unsupported accessibility evidence index');
  assert.deepEqual(index.targets, targets, 'every required platform target must be present, in canonical order');
  const targetIds = new Set();
  for (const target of index.targets) {
    assert.ok(typeof target.id === 'string' && target.id.length > 0 && !targetIds.has(target.id), 'duplicate or invalid target');
    assert.ok(['web', 'native', 'tauri'].includes(target.platform), 'invalid target platform');
    targetIds.add(target.id);
  }
  const componentIds = new Set(manifest.components.map((component) => `${component.package}:${component.name}`));
  assert.equal(componentIds.size, manifest.components.length, 'duplicate manifest component');
  const reference = (path) => {
    assert.ok(
      typeof path === 'string' && !isAbsolute(path) && !path.includes('\\') && path.split('/').every((part) => part && part !== '.' && part !== '..'),
      'invalid evidence path',
    );
    const resolved = resolve(repository, path);
    assert.ok(!relative(repository, resolved).startsWith('..'), 'evidence escaped repository');
    assert.ok(existsSync(resolved) && statSync(resolved).isFile(), `missing evidence reference: ${path}`);
  };
  const recordIds = new Set();
  for (const record of index.records) {
    assert.ok(typeof record.id === 'string' && record.id && !recordIds.has(record.id), 'duplicate or invalid evidence record');
    recordIds.add(record.id);
    assert.ok(kinds.has(record.kind), 'invalid evidence kind');
    assert.ok(typeof record.scope === 'string' && record.scope.length >= 12, 'evidence requires its actual scope');
    assert.ok(record.targets?.length > 0 && record.targets.every((id) => targetIds.has(id)), 'evidence references an unknown target');
    assert.ok(record.components?.length > 0 && record.components.every((id) => componentIds.has(id)), 'evidence references an unknown component');
    assert.ok(record.references?.length > 0, 'evidence requires a reference');
    for (const path of record.references) {
      reference(path);
      assert.match(record.sha256?.[path] ?? '', /^[a-f0-9]{64}$/, `evidence requires a SHA256: ${path}`);
      assert.equal(
        createHash('sha256')
          .update(readFileSync(join(repository, path)))
          .digest('hex'),
        record.sha256[path],
        `evidence digest drift: ${path}`,
      );
    }
    assert.deepEqual(Object.keys(record.sha256).sort(), [...new Set(record.references)].sort(), 'evidence digests must match the retained references');
    if (record.receipt) {
      assert.ok(record.references.includes(record.receipt.path), 'runtime receipt must be a retained reference');
      assert.equal(record.kind, 'axe', 'embedded receipt requires axe evidence');
      assert.equal(record.receipt.format, 'embedded-axe', 'unknown runtime receipt format');
      const receipt = JSON.parse(readFileSync(join(repository, record.receipt.path), 'utf8'));
      validateReport(receipt);
      assert.equal(receipt.origin, 'tauri://localhost', 'runtime receipt must come from the embedded origin');
      assert.match(receipt.binarySha256, /^[a-f0-9]{64}$/, 'runtime receipt requires the actual binary digest');
    }
    assert.match(record.sourceHead, /^[a-f0-9]{40}$/, 'observed evidence needs its actual source revision');
  }
  const rows = manifest.components.map((component) => {
    const id = `${component.package}:${component.name}`;
    const cells = {};
    for (const target of index.targets) {
      const availability = component.platforms[target.platform];
      assert.ok(availability && ['available', 'fallback', 'unavailable'].includes(availability.status), `${id}: missing ${target.platform} availability`);
      if (component.kind !== 'component') {
        cells[target.id] = {
          status: 'not-applicable',
          reason: `No standalone accessible control: ${component.kind}. Package tests cover this exported surface.`,
        };
      } else if (availability.status === 'unavailable') {
        assert.ok(availability.reason?.length >= 12, `${id}: unsupported platform requires a reason`);
        cells[target.id] = {
          status: 'unsupported',
          reason: availability.reason,
        };
      } else {
        const sourceReferences = [...new Set(component.accessibility.evidence)];
        assert.ok(sourceReferences.length > 0, `${id}: a component has no source evidence reference`);
        for (const path of sourceReferences) reference(path);
        const records = index.records.filter((record) => record.targets.includes(target.id) && record.components.includes(id)).map((record) => record.id);
        cells[target.id] = {
          status: 'evidence',
          availability: availability.status,
          sourceReferences,
          records,
          qualification: records.length ? 'partial-recorded-scope' : 'source-inspected-only',
          ...(availability.reason ? { reason: availability.reason } : {}),
        };
      }
    }
    return { id, kind: component.kind, cells };
  });
  return {
    schemaVersion: 1,
    statement:
      'Tested against WCAG 2.2 AA at the recorded scope, not a compliance certification. Source references are not runtime proof. No web screen-reader support is claimed.',
    inputs: { manifest: manifestPath, evidenceIndex: indexPath },
    targets: index.targets,
    records: index.records,
    components: rows,
  };
}

export function checkMatrix(repository = root, generate = false) {
  const manifest = JSON.parse(readFileSync(join(repository, manifestPath), 'utf8'));
  const index = JSON.parse(readFileSync(join(repository, indexPath), 'utf8'));
  const output = `${JSON.stringify(buildMatrix(manifest, index, repository), null, 2)}\n`;
  if (generate) writeFileSync(join(repository, outputPath), output);
  else assert.equal(readFileSync(join(repository, outputPath), 'utf8'), output, 'accessibility matrix drifted; run npm run gen:a11y-matrix');
  return {
    components: manifest.components.length,
    targets: index.targets.length,
    records: index.records.length,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    assert.ok(process.argv.length === 3 && ['gen', 'check'].includes(process.argv[2]), 'usage: accessibility-matrix.mjs gen|check');
    console.log(checkMatrix(root, process.argv[2] === 'gen'));
  } catch (error) {
    console.error(error.code ? `accessibility matrix: ${error.code}` : error.message);
    process.exitCode = 1;
  }
}
