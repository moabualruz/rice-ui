import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { collectVoiceOverCases } from './voiceover-case-evidence.mjs';

const event = (kind, value) =>
  `VOICEOVER-${kind} ${JSON.stringify({ scene: 'catalog', component: 'BarChart', case: 'default', ...(kind === 'SPOKEN' ? { schema: 'rice-ui/voiceover-spoken-output/v1', channel: 'XCUIVoiceOverService.Output.utterance' } : {}), ...value })}\n`;
const full = 'A complete original native accessible name that extends beyond sixty-four characters.';
const target = event('TARGET', { nativeLabel: full });
const result = (missingNames) => event('CASE-RESULT', { nativeNames: [full], missingNames, namesComplete: missingNames.length === 0 });

test('a complete native name requires an actual complete utterance and matching native summary', () => {
  assert.equal(collectVoiceOverCases(target + event('SPOKEN', { utterance: `${full} Image` }) + result([]))[0].namesComplete, true);
});

test('a truncated utterance cannot pass even when the summary claims success', () => {
  const actual = collectVoiceOverCases(target + event('SPOKEN', { utterance: full.slice(0, 64) }) + result([]))[0];
  assert.equal(actual.namesComplete, false);
  assert.equal(actual.summaryConsistent, false);
  assert.deepEqual(actual.missingNames, [full]);
});

test('native AX names, empty speech and partial fragments never replace the full spoken-name oracle', () => {
  for (const utterances of [[], [''], [full.slice(0, 64), full.slice(64)]]) {
    const actual = collectVoiceOverCases(target + utterances.map((utterance) => event('SPOKEN', { utterance })).join('') + result([full]))[0];
    assert.equal(actual.namesComplete, false);
    assert.deepEqual(actual.missingNames, [full]);
  }
});

test('a failed case does not hide subsequent case evidence or lend it speech', () => {
  const failed = target + event('SPOKEN', { utterance: full.slice(0, 64) }) + result([full]);
  const passed = (target + event('SPOKEN', { utterance: full }) + result([])).replaceAll('"case":"default"', '"case":"next"');
  const actual = collectVoiceOverCases(failed + passed);
  assert.deepEqual(
    actual.map((item) => [item.case, item.namesComplete]),
    [
      ['default', false],
      ['next', true],
    ],
  );
});

test('missing or duplicate case summaries fail closed', () => {
  assert.equal(collectVoiceOverCases(target + event('SPOKEN', { utterance: full }))[0].namesComplete, false);
  assert.throws(() => collectVoiceOverCases(target + result([full]) + result([full])), /Duplicate native case result/);
});

test('native unmatched names keep the XCTest failure but no longer abort sibling name cases', () => {
  const source = readFileSync(new URL('../apps/native-playground/a11y/ios-audit/AuditTests/AuditTests.swift', import.meta.url), 'utf8');
  assert.ok(source.includes('XCTAssertTrue(unmatched.isEmpty, "VoiceOver did not speak native names:'));
  assert.ok(source.includes('let namesComplete = try traverse()'));
  assert.ok(source.includes('if namesComplete {\n        spoken += 1'));
  assert.ok(source.includes('XCTAssertEqual(spoken, cases.count)'));
  assert.ok(!source.includes('throw CatalogSetupError.unreachable(item.component + "/" + item.name)'));
});

test('only the native service output channel can supply speech', () => {
  for (const invalid of [{ channel: 'AXLabel' }, { schema: 'other' }, { channel: undefined }]) {
    assert.throws(() => collectVoiceOverCases(target + event('SPOKEN', { utterance: full, ...invalid }) + result([])), /Unsupported native spoken-output channel/);
  }
});

test('retained prefix diagnostics never qualify or concatenate missing names', () => {
  const prefix = full.slice(0, 64);
  const actual = collectVoiceOverCases(target + event('SPOKEN', { utterance: prefix }) + result([full]))[0];
  assert.equal(actual.namesComplete, false);
  assert.equal(actual.outputDiagnostics.longestUtteranceLength, 64);
  assert.deepEqual(actual.outputDiagnostics.missingNamePrefixes, [{ nativeName: full, longestSpokenPrefix: prefix }]);
});
