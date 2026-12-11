import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const matrix = JSON.parse(readFileSync(join(root, 'docs/screen-reader-host-matrix.json'), 'utf8'));
const required = [
  'web-browser-engines',
  'macos-wkwebview',
  'linux-webkitgtk',
  'windows-webview2',
  'ios-simulator',
  'android-emulator',
];

test('every required host row exists exactly once', () => {
  assert.deepEqual(matrix.hosts.map((row) => row.id).sort(), [...required].sort());
});

test('rows name host, renderer, technology, flows, evidence, result and scope', () => {
  for (const row of matrix.hosts) {
    for (const key of ['host', 'renderer', 'assistiveTechnology', 'scope', 'result', 'mode']) {
      assert.ok(typeof row[key] === 'string' && row[key], `${row.id}.${key}`);
    }
    assert.ok(Array.isArray(row.flows), `${row.id}.flows`);
    assert.ok(row.evidence.length > 0, `${row.id} evidence`);
  }
});

test('evidence files exist and match their recorded SHA256', () => {
  for (const row of matrix.hosts) {
    for (const item of row.evidence) {
      const file = join(root, item.path);
      assert.ok(existsSync(file), `${row.id}: ${item.path} missing`);
      const digest = createHash('sha256').update(readFileSync(file)).digest('hex');
      assert.equal(digest, item.sha256, `${row.id}: ${item.path} digest`);
    }
  }
});

test('only a real run can be qualified; audit-only and absent runs stay not-qualified', () => {
  for (const row of matrix.hosts) {
    assert.ok(['real-run', 'audit-only', 'none'].includes(row.mode), `${row.id} mode`);
    if (row.mode !== 'real-run') {
      assert.equal(row.result, 'not-qualified', `${row.id} promoted without a real run`);
      assert.ok(!/^qualified/.test(row.result));
    } else {
      assert.ok(row.flows.length > 0, `${row.id} real run names flows`);
      assert.match(row.scope, /simulator|emulator/i, `${row.id} scope states its limit`);
    }
  }
});

test('unqualified hosts that need a human carry a named owner', () => {
  for (const row of matrix.hosts) {
    if (row.id !== "web-browser-engines" && row.result === "not-qualified") assert.ok(row.owner, `${row.id} needs an owner`);
  }
  assert.ok(matrix.hosts.find((row) => row.id === 'windows-webview2').owner);
});

test('no dash punctuation in the matrix', () => {
  const text = readFileSync(join(root, 'docs/screen-reader-host-matrix.json'), 'utf8');
  assert.ok(!/[\u2013\u2014]/.test(text));
});
