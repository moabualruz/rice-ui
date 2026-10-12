import { describe, expect, test } from 'vitest';
import { LAYER_ORDER } from './config.js';
import { defaultConfigLabels, displayValue, layerWord } from './configLabels.js';

describe('defaultConfigLabels', () => {
  test('every layer has a word, in the contract order', () => {
    expect(Object.keys(defaultConfigLabels.layers).sort()).toEqual([...LAYER_ORDER].sort());
    for (const layer of LAYER_ORDER) expect(layerWord(defaultConfigLabels, layer)).toMatch(/\S/);
  });
  test('the sentence functions put the counts and names in the sentence', () => {
    expect(defaultConfigLabels.pendingChanges(1)).toBe('1 pending change');
    expect(defaultConfigLabels.pendingChanges(3)).toBe('3 pending changes');
    expect(defaultConfigLabels.problemsHeading(1)).toBe('1 problem to fix');
    expect(defaultConfigLabels.problemsHeading(2)).toBe('2 problems to fix');
    expect(defaultConfigLabels.source('Environment')).toBe('Source: Environment');
    expect(defaultConfigLabels.locked('System file')).toBe('Locked by the System file');
    expect(defaultConfigLabels.overridden('Environment')).toMatch(/Overridden by Environment/);
    expect(defaultConfigLabels.defaultValue('5s')).toBe('Default: 5s');
    expect(defaultConfigLabels.explainWinner('Environment')).toBe('The value comes from: Environment');
    expect(defaultConfigLabels.stepOf(2, 5)).toBe('Step 2 of 5');
  });
});

describe('displayValue', () => {
  test.each([
    [undefined, 'Not set'],
    [null, 'Not set'],
    ['', 'Not set'],
    ['text', 'text'],
    [0, '0'],
    [false, 'false'],
    [['a', 1], '["a",1]'],
    [{ a: 1 }, '{"a":1}'],
  ])('%j', (value, want) => {
    expect(displayValue(value, 'Not set')).toBe(want);
  });
});
