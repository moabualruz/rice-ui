import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildMatrix, checkMatrix, targets } from './accessibility-matrix.mjs';

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), 'rice-a11y-matrix-'));
  writeFileSync(join(directory, 'test.tsx'), 'export const covered = true;\n');
  const manifest = {
    components: [
      {
        package: '@moabualruz/rice-ui-web',
        name: 'Button',
        kind: 'component',
        platforms: {
          web: { status: 'available' },
          native: {
            status: 'fallback',
            reason: 'Use the separately tested native Button.',
          },
          tauri: { status: 'available' },
        },
        accessibility: { evidence: ['test.tsx'] },
      },
    ],
  };
  const index = {
    schemaVersion: 1,
    targets: structuredClone(targets),
    records: [],
  };
  return {
    directory,
    manifest,
    index,
    close: () => rmSync(directory, { recursive: true, force: true }),
  };
}

function mutate(check) {
  const data = fixture();
  try {
    check(data);
  } finally {
    data.close();
  }
}

test('generated committed matrix covers the actual manifest and canonical platform set', () => {
  assert.equal(checkMatrix().targets, 13);
});

test('source references never become a runtime or screen-reader qualification', () => {
  mutate(({ directory, manifest, index }) => {
    const result = buildMatrix(manifest, index, directory);
    assert.equal(Object.keys(result.components[0].cells).length, 13);
    assert.ok(Object.values(result.components[0].cells).every((cell) => cell.qualification === 'source-inspected-only'));
    assert.match(result.statement, /not runtime proof/);
  });
});

test('an added component with no reference fails instead of disappearing from the matrix', () => {
  mutate(({ directory, manifest, index }) => {
    manifest.components.push({
      ...manifest.components[0],
      name: 'NewControl',
      accessibility: { evidence: [] },
    });
    assert.throws(() => buildMatrix(manifest, index, directory), /no source evidence/);
  });
});

test('missing target or target availability cannot produce a green matrix', () => {
  mutate(({ directory, manifest, index }) => {
    index.targets.pop();
    assert.throws(() => buildMatrix(manifest, index, directory), /every required platform/);
    index.targets = structuredClone(targets);
    delete manifest.components[0].platforms.tauri;
    assert.throws(() => buildMatrix(manifest, index, directory), /missing tauri/);
  });
});

test('missing files, directories, traversal and unsupported cells without reasons fail', () => {
  for (const path of ['gone.txt', '.', '../outside.txt']) {
    mutate(({ directory, manifest, index }) => {
      manifest.components[0].accessibility.evidence = [path];
      assert.throws(() => buildMatrix(manifest, index, directory), /evidence/);
    });
  }
  mutate(({ directory, manifest, index }) => {
    manifest.components[0].platforms.native = { status: 'unavailable' };
    assert.throws(() => buildMatrix(manifest, index, directory), /requires a reason/);
  });
});

test('unknown coverage or duplicate evidence records fail', () => {
  mutate(({ directory, manifest, index }) => {
    const record = {
      id: 'record',
      kind: 'axe',
      sourceHead: '0'.repeat(40),
      scope: 'Only a recorded fixture scope.',
      targets: ['WEB-chromium'],
      components: ['missing'],
      references: ['test.tsx'],
    };
    index.records.push(record);
    assert.throws(() => buildMatrix(manifest, index, directory), /unknown component/);
    record.components = ['@moabualruz/rice-ui-web:Button'];
    index.records.push(record);
    assert.throws(() => buildMatrix(manifest, index, directory), /duplicate or invalid evidence/);
  });
});
