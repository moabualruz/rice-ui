import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { assertIndependentOutput, assertNegativeObservation, assertPositiveObservation, assertStaticHtml, bindPackages, CSP, SUPPORTED } from '../fixtures/csp/contract.mjs';

const html = '<html><head><script type="module" src="./assets/index-12345678.js"></script><link rel="stylesheet" href="./assets/index-12345678.css"></head><body></body></html>';
test('contract is exact default-src self with an explicit bounded allowlist', () => {
  assert.equal(CSP, "default-src 'self'");
  assert.deepEqual(SUPPORTED, ['Button', 'Kbd', 'Badge', 'Notice']);
  assert.doesNotMatch(CSP, /unsafe-inline|unsafe-eval|nonce|sha256/);
});
test('immutable packed inputs cannot be an output parent', () => {
  assert.throws(() => assertIndependentOutput('/proof/pack', '/proof/pack'));
  assert.throws(() => assertIndependentOutput('/proof/pack', '/proof/pack/fixtures/csp'));
  assertIndependentOutput('/proof/pack', '/proof/csp');
  assertIndependentOutput('/proof/pack', '/different/csp');
});
test('symlinked output ancestors cannot write into frozen packed inputs', () => {
  const dir = mkdtempSync(join(process.env.RICE_UI_CSP_TEST_TMP ?? tmpdir(), 'csp-output-'));
  try {
    const pack = join(dir, 'pack');
    mkdirSync(pack);
    symlinkSync(pack, join(dir, 'alias'), 'dir');
    assert.throws(() => assertIndependentOutput(pack, join(dir, 'alias/fixtures/csp')));
    assertIndependentOutput(pack, join(dir, 'new-proof'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test('only external relative hashed build assets qualify', () => {
  assertStaticHtml(html);
  for (const bad of [
    html.replace('</body>', '<style>body{color:red}</style></body>'),
    html.replace('<body>', '<body style="color:red">'),
    html.replace('<body>', '<body onload="alert(1)">'),
    html.replace('</body>', '<script>alert(1)</script></body>'),
    html.replace('./assets/index-12345678.js', 'https://example.test/index.js'),
    html.replace('./assets/index-12345678.css', 'data:text/css,a{}'),
    html.replace('./assets/index-12345678.js', './assets/index.js'),
  ])
    assert.throws(() => assertStaticHtml(bad));
});
test('positive controls reject transient styles and policy violations', () => {
  const clean = { violations: [], styles: [], pressableStyle: false };
  assertPositiveObservation(clean);
  assert.throws(() =>
    assertPositiveObservation({
      ...clean,
      violations: [{ directive: 'script-src-elem' }],
    }),
  );
  assert.throws(() => assertPositiveObservation({ ...clean, styles: [{ tag: 'DIV' }] }));
  assert.throws(() => assertPositiveObservation({ ...clean, pressableStyle: true }));
});
test('negative controls require the exact enforced policy and blocked stylesheet', () => {
  const blocked = {
    violations: [
      {
        directive: 'style-src-elem',
        blocked: 'inline',
        policy: CSP,
        disposition: 'enforce',
      },
    ],
    pressableStyle: true,
    pressableRules: 0,
  };
  assertNegativeObservation(blocked);
  assert.throws(() => assertNegativeObservation({ ...blocked, violations: [] }));
  assert.throws(() => assertNegativeObservation({ ...blocked, pressableStyle: false }));
  assert.throws(() => assertNegativeObservation({ ...blocked, pressableRules: 1 }));
  for (const change of [
    { disposition: 'report' },
    { policy: "default-src 'self'; style-src 'unsafe-inline'" },
    { directive: 'script-src-elem' },
    { blocked: 'https://example.test' },
  ]) {
    assert.throws(() =>
      assertNegativeObservation({
        ...blocked,
        violations: [{ ...blocked.violations[0], ...change }],
      }),
    );
  }
});
test('packed binding validates bytes, versions, filename containment and both digests', () => {
  const parent = process.env.RICE_UI_CSP_TEST_TMP ?? tmpdir();
  const dir = mkdtempSync(join(parent, 'csp-contract-'));
  const packages = ['core', 'tokens', 'web'].map((name) => {
    const bytes = Buffer.from(name);
    const filename = `${name}.tgz`;
    writeFileSync(join(dir, filename), bytes);
    return {
      name: `@moabualruz/rice-ui-${name}`,
      version: '0.5.0',
      filename,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      integrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}`,
    };
  });
  const report = (entries) => writeFileSync(join(dir, 'pack-report.json'), JSON.stringify({ packages: entries }));
  try {
    report(packages);
    assert.equal(bindPackages(dir).packages.length, 3);
    for (const change of [{ filename: '../core.tgz' }, { sha256: '0'.repeat(64) }, { integrity: 'sha512-AAAA' }, { version: '0.6.0' }]) {
      report([{ ...packages[0], ...change }, ...packages.slice(1)]);
      assert.throws(() => bindPackages(dir));
    }
    report([...packages, packages[0]]);
    assert.throws(() => bindPackages(dir));
    report(packages);
    writeFileSync(join(dir, packages[0].filename), 'modified');
    assert.throws(() => bindPackages(dir));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
