import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../apps/native-playground/a11y/ios-audit.sh', import.meta.url));
const fixtureOnly = { skip: process.platform === 'win32' };

function fixture(t, { voiceover = '0', contentSize = 'medium', nativeExit = 0, restoreFailure = false, earlyExit = false, restoreMismatch = false } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'rice-ios-audit-settings-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const bin = join(directory, 'bin');
  const state = join(directory, 'state.json');
  const trace = join(directory, 'trace.jsonl');
  mkdirSync(bin);
  writeFileSync(state, JSON.stringify({ voiceover, contentSize }));
  const stub = `#!${process.execPath}
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
const tool = basename(process.argv[1]);
const args = process.argv.slice(2);
const state = JSON.parse(readFileSync(process.env.FIXTURE_STATE, 'utf8'));
appendFileSync(process.env.FIXTURE_TRACE, JSON.stringify({ tool, args }) + '\\n');
if (tool === 'xcrun') {
  if (args.join(' ') === 'simctl spawn fixture-device defaults read com.apple.Accessibility VoiceOverTouchEnabled') console.log(state.voiceover);
  else if (args.join(' ') === 'simctl spawn fixture-device defaults write com.apple.Accessibility VoiceOverTouchEnabled -bool false') state.voiceover = '0';
  else if (args.join(' ') === 'simctl ui fixture-device content_size') console.log(state.contentSize);
  else if (args.slice(0, 4).join(' ') === 'simctl ui fixture-device content_size' && args.length === 5) {
    if (process.env.FIXTURE_RESTORE_FAILURE === '1' && args[4] === process.env.FIXTURE_BASELINE) process.exit(71);
    if (process.env.FIXTURE_RESTORE_MISMATCH === '1' && args[4] === process.env.FIXTURE_BASELINE) {
      appendFileSync(process.env.FIXTURE_TRACE, JSON.stringify({ tool: 'fixture-setter-result', status: 0 }) + '\\n');
    } else state.contentSize = args[4];
    if (process.env.FIXTURE_EARLY_EXIT === '1' && args[4] !== process.env.FIXTURE_BASELINE) {
      writeFileSync(process.env.FIXTURE_STATE, JSON.stringify(state));
      process.exit(72);
    }
  } else process.exit(99);
  writeFileSync(process.env.FIXTURE_STATE, JSON.stringify(state));
} else if (tool === 'xcodebuild' && args[0] === '-version') console.log('Fixture Xcode');
else if (tool === 'xcodebuild' && args[0] === 'test') {
  state.voiceover = '1';
  writeFileSync(process.env.FIXTURE_STATE, JSON.stringify(state));
  console.log('VOICEOVER-CATALOG fixture-only');
  console.log('Executed 1 test');
  setTimeout(() => { process.exitCode = Number(process.env.FIXTURE_NATIVE_EXIT); }, 150);
} else process.exit(98);
`;
  for (const tool of ['xcrun', 'xcodebuild']) writeFileSync(join(bin, tool), stub, { mode: 0o755 });
  const result = spawnSync('/bin/bash', [script], {
    env: {
      ...process.env,
      PATH: `${bin}${delimiter}${dirname(process.execPath)}${delimiter}/usr/bin${delimiter}/bin`,
      IOS_UDID: 'fixture-device',
      CONTENT_SIZE: 'accessibility-extra-extra-extra-large',
      CATALOG_SCENE: '',
      CATALOG_VOICEOVER: '0',
      CATALOG_TEST_TIMEOUT_SECONDS: '5',
      OUT_DIR: join(directory, 'output'),
      FIXTURE_STATE: state,
      FIXTURE_TRACE: trace,
      FIXTURE_BASELINE: contentSize,
      FIXTURE_NATIVE_EXIT: String(nativeExit),
      FIXTURE_RESTORE_FAILURE: restoreFailure ? '1' : '0',
      FIXTURE_EARLY_EXIT: earlyExit ? '1' : '0',
      FIXTURE_RESTORE_MISMATCH: restoreMismatch ? '1' : '0',
    },
    encoding: 'utf8',
    timeout: 10000,
  });
  assert.ifError(result.error);
  const calls = readFileSync(trace, 'utf8').trim().split('\n').map(JSON.parse);
  return { result, calls, state: JSON.parse(readFileSync(state, 'utf8')) };
}

test('native wrapper restores the exact non-default baseline and the scoped service', fixtureOnly, (t) => {
  const actual = fixture(t);
  assert.equal(actual.result.status, 0, actual.result.stderr);
  assert.deepEqual(actual.state, { voiceover: '0', contentSize: 'medium' });
  assert.match(actual.result.stdout, /settings-restored\t1/);
});

test('native failure preserves its exit status after verified settings restoration', fixtureOnly, (t) => {
  const actual = fixture(t, { contentSize: 'extra-large', nativeExit: 43 });
  assert.equal(actual.result.status, 43, actual.result.stderr);
  assert.deepEqual(actual.state, { voiceover: '0', contentSize: 'extra-large' });
});

test('an enabled or unknown VoiceOver baseline refuses without changing settings or launching tests', fixtureOnly, (t) => {
  for (const voiceover of ['1', 'unknown']) {
    const actual = fixture(t, { voiceover });
    assert.equal(actual.result.status, 2);
    assert.deepEqual(actual.state, { voiceover, contentSize: 'medium' });
    assert.equal(actual.calls.length, 1);
  }
});

test('unknown font baseline refuses before settings changes or test launch', fixtureOnly, (t) => {
  for (const contentSize of ['unknown', 'unsupported', 'unexpected']) {
    const actual = fixture(t, { contentSize });
    assert.equal(actual.result.status, 2);
    assert.deepEqual(actual.state, { voiceover: '0', contentSize });
    assert.equal(actual.calls.length, 2);
  }
});

test('restoration failure cannot report successful closeout', fixtureOnly, (t) => {
  const actual = fixture(t, { restoreFailure: true });
  assert.equal(actual.result.status, 1);
  assert.match(actual.result.stderr, /native settings restoration failed/);
  assert.match(actual.result.stdout, /settings-restored\t0/);
});

test('EXIT cleanup restores settings changed before an early failure without launching native tests', fixtureOnly, (t) => {
  const actual = fixture(t, { earlyExit: true });
  assert.equal(actual.result.status, 72, actual.result.stderr);
  assert.deepEqual(actual.state, { voiceover: '0', contentSize: 'medium' });
  assert.equal(
    actual.calls.some((call) => call.tool === 'xcodebuild'),
    false,
  );
  const sizes = actual.calls.filter((call) => call.tool === 'xcrun' && call.args[3] === 'content_size' && call.args.length === 5).map((call) => call.args[4]);
  assert.deepEqual(sizes, ['accessibility-extra-extra-extra-large', 'medium']);
});

test('a successful restoration setter with mismatched readback cannot qualify closeout', fixtureOnly, (t) => {
  const actual = fixture(t, { restoreMismatch: true });
  assert.equal(actual.result.status, 1, actual.result.stderr);
  assert.ok(actual.calls.some((call) => call.tool === 'fixture-setter-result' && call.status === 0));
  assert.deepEqual(actual.state, { voiceover: '0', contentSize: 'accessibility-extra-extra-extra-large' });
  assert.match(actual.result.stderr, /native settings restoration failed/);
  assert.match(actual.result.stdout, /settings-restored\t0/);
});
