import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

function recordedMacFixture(directory, index) {
  const path = 'macos-arm64-embedded-axe.json';
  const source = new URL('../docs/prototype-evidence/platform-matrix/macos-arm64-embedded-axe.json', import.meta.url);
  cpSync(source, join(directory, path));
  const record = {
    id: 'native-macos-record',
    kind: 'axe',
    sourceHead: '0'.repeat(40),
    scope: 'Only the retained embedded macOS fixture scope.',
    targets: ['DSK-macos-arm64'],
    components: ['@moabualruz/rice-ui-web:Button'],
    references: [path],
    sha256: {
      [path]: createHash('sha256')
        .update(readFileSync(join(directory, path)))
        .digest('hex'),
    },
    receipt: { path, format: 'embedded-axe' },
  };
  index.records.push(record);
  return { path, record };
}

test('actual retained runtime bytes must match the indexed SHA256', () => {
  mutate(({ directory, manifest, index }) => {
    const { path } = recordedMacFixture(directory, index);
    assert.equal(buildMatrix(manifest, index, directory).components[0].cells['DSK-macos-arm64'].qualification, 'partial-recorded-scope');
    const receipt = JSON.parse(readFileSync(join(directory, path), 'utf8'));
    receipt.ok = false;
    receipt.checked = 0;
    receipt.violations = [{ id: 'button-name', impact: 'critical' }];
    writeFileSync(join(directory, path), JSON.stringify(receipt));
    assert.throws(() => buildMatrix(manifest, index, directory), /evidence digest drift/);
  });
});

test('failed, incomplete or violating existing embedded receipts fail even with refreshed digests', () => {
  for (const change of [
    (receipt) => {
      receipt.ok = false;
    },
    (receipt) => {
      receipt.checked = 0;
    },
    (receipt) => {
      receipt.violations = [{ id: 'button-name', impact: 'critical' }];
    },
  ]) {
    mutate(({ directory, manifest, index }) => {
      const { path, record } = recordedMacFixture(directory, index);
      const receipt = JSON.parse(readFileSync(join(directory, path), 'utf8'));
      change(receipt);
      writeFileSync(join(directory, path), JSON.stringify(receipt));
      record.sha256[path] = createHash('sha256')
        .update(readFileSync(join(directory, path)))
        .digest('hex');
      assert.throws(() => buildMatrix(manifest, index, directory), /embedded probe failed|not all scoped stories|webview had violations/);
    });
  }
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
      sha256: {
        'test.tsx': createHash('sha256')
          .update(readFileSync(join(directory, 'test.tsx')))
          .digest('hex'),
      },
    };
    index.records.push(record);
    assert.throws(() => buildMatrix(manifest, index, directory), /unknown component/);
    record.components = ['@moabualruz/rice-ui-web:Button'];
    index.records.push(record);
    assert.throws(() => buildMatrix(manifest, index, directory), /duplicate or invalid evidence/);
  });
});
