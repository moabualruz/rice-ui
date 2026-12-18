import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const source = readFileSync(join(root, 'docs/screen-reader-host-matrix.json'), 'utf8');
const matrix = JSON.parse(source);

const required = ['web-browser-engines', 'macos-wkwebview', 'linux-webkitgtk', 'windows-webview2', 'ios-simulator', 'android-emulator'];
// The hosts on which a screen reader was really run, and the one result that run supports. Review the retained
// output before adding or changing an entry: this list, not the matrix text, is what promotes a host.
const realRuns = {
  'ios-simulator': { technology: 'VoiceOver', result: 'focus-order-only', receipt: 'docs/prototype-evidence/a11y-fixed/ios-s1-walk.tsv' },
  'android-emulator': { technology: 'TalkBack 16.0.0.738667889', result: 'spoken-limited', receipt: 'docs/prototype-evidence/platform-matrix/native-scoped-0c7aa04.json' },
};
const filled = (value) => typeof value === 'string' && value.trim() !== '';

function check(candidate) {
  assert.equal(candidate.schemaVersion, 1);
  assert.ok(filled(candidate.statement), 'statement');
  assert.deepEqual(candidate.hosts.map((row) => row.id).sort(), [...required].sort());
  const seen = new Set();
  for (const row of candidate.hosts) {
    for (const key of ['host', 'renderer', 'assistiveTechnology', 'scope', 'result', 'mode']) assert.ok(filled(row[key]), `${row.id}.${key}`);
    assert.ok(Array.isArray(row.flows) && row.flows.length > 0 && row.flows.every(filled), `${row.id}.flows`);
    for (const key of ['owner', 'plannedTechnology']) assert.ok(row[key] === null || filled(row[key]), `${row.id}.${key}`);

    const run = realRuns[row.id];
    if (run) {
      assert.deepEqual([row.mode, row.result, row.assistiveTechnology], ['real-run', run.result, run.technology], row.id);
      assert.ok(
        row.evidence.some((item) => item.path === run.receipt),
        `${row.id} cites its screen-reader receipt`,
      );
    } else {
      assert.deepEqual([row.mode, row.result, row.assistiveTechnology], ['audit-only', 'not-qualified', 'none run'], row.id);
      // A host that still needs a person to run a screen reader names that person's role.
      if (row.plannedTechnology) assert.ok(filled(row.owner), `${row.id} needs an owner`);
    }

    assert.ok(Array.isArray(row.evidence) && row.evidence.length > 0, `${row.id}.evidence`);
    for (const item of row.evidence) {
      assert.match(item.path, /^docs\/prototype-evidence\/(?:[\w-]+\/)+[\w.-]+$/, `${row.id}: ${item.path} is not a retained evidence file`);
      assert.ok(!seen.has(item.path), `${item.path} is cited twice`);
      seen.add(item.path);
      const digest = createHash('sha256')
        .update(readFileSync(join(root, item.path)))
        .digest('hex');
      assert.equal(digest, item.sha256, `${row.id}: ${item.path} digest`);
    }
  }
}

test('every host row is complete, backed by retained evidence and claims only its reviewed result', () => {
  check(matrix);
});

test('a wrong matrix is refused', () => {
  const at = (id, change) => (copy) => change(copy.hosts.find((row) => row.id === id));
  const promote = (row) => Object.assign(row, { mode: 'real-run', result: 'qualified', assistiveTechnology: 'VoiceOver', scope: 'simulator' });
  const wrong = {
    'a host promoted by its own text': at('macos-wkwebview', promote),
    'the web promoted by its own text': at('web-browser-engines', promote),
    'a stronger result for a real run': at('ios-simulator', (row) => Object.assign(row, { result: 'certified' })),
    'a real run without its receipt': at('android-emulator', (row) => row.evidence.pop()),
    'evidence outside the retained files': at('linux-webkitgtk', (row) => Object.assign(row.evidence[0], { path: 'README.md' })),
    'evidence outside the repository': at('linux-webkitgtk', (row) => Object.assign(row.evidence[0], { path: 'docs/prototype-evidence/../../../x' })),
    'evidence of another host': at('linux-webkitgtk', (row) => row.evidence.push({ ...matrix.hosts[1].evidence[0] })),
    'a wrong digest': at('windows-webview2', (row) => Object.assign(row.evidence[0], { sha256: '0'.repeat(64) })),
    'empty flows': at('windows-webview2', (row) => Object.assign(row, { flows: [1, null, ''] })),
    'a blank owner': at('windows-webview2', (row) => Object.assign(row, { owner: ' ' })),
    'a missing host': (copy) => copy.hosts.pop(),
    'a missing statement': (copy) => delete copy.statement,
  };
  for (const [name, change] of Object.entries(wrong)) {
    const copy = structuredClone(matrix);
    change(copy);
    assert.throws(() => check(copy), name);
  }
});

test('no dash punctuation in the matrix', () => {
  assert.ok(!/[\u2013\u2014]/.test(source));
});
