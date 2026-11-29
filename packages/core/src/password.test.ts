import { expect, test } from 'vitest';

import { countCharacters, passwordConfirmation, passwordStrength } from './password';

test('length decides acceptance and most of the score', () => {
  expect(passwordStrength('')).toMatchObject({ score: 0, lengthState: 'empty', acceptable: false });
  expect(passwordStrength('Ab1!')).toMatchObject({ score: 1, lengthState: 'too-short', acceptable: false });
  expect(passwordStrength('x'.repeat(129))).toMatchObject({ lengthState: 'too-long', acceptable: false });
  expect(passwordStrength('frogpond').score).toBe(1);
  expect(passwordStrength('frogPond').score).toBe(2);
  expect(passwordStrength('frogpondlake').score).toBe(2);
  expect(passwordStrength('frogPond7ake').score).toBe(3);
  expect(passwordStrength('frogpondlakehill').score).toBe(3);
  expect(passwordStrength('frogPondlakehill').score).toBe(4);
  expect(passwordStrength('frog pond lake hill forest').score).toBe(4);
});

test('a whole-password guess scores weak even when long enough', () => {
  for (const guess of ['Password123!', 'qwertyuiop', '1234567890123', 'aaaaaaaaaa', 'zyxwvutsrq']) {
    const result = passwordStrength(guess);
    expect(result.guessable, guess).toBe(true);
    expect(result.score, guess).toBe(1);
  }
  expect(passwordStrength('administrator forest lake').guessable).toBe(false);
  expect(passwordStrength('abc').guessable).toBe(false);
  expect(passwordStrength('a1b2c3d4e5').guessable).toBe(false);
});

test('rules report what is met, and the policy is configurable', () => {
  const result = passwordStrength('Gr8 frog pond!');
  expect(Object.fromEntries(result.rules.map((r) => [r.id, r.met]))).toEqual({ length: true, long: false, case: true, digit: true, symbol: true });
  expect(passwordStrength('abcdefgh', { minLength: 10 }).lengthState).toBe('too-short');
  expect(passwordStrength('frogpondla', { minLength: 6, recommendedLength: 10 }).rules.find((r) => r.id === 'long')?.met).toBe(true);
});

test('characters are counted as code points, and confirmation compares exactly', () => {
  expect(countCharacters('🔑🔑')).toBe(2);
  expect(passwordStrength('🔑'.repeat(8)).lengthState).toBe('valid');
  expect(passwordConfirmation('a', '')).toBe('empty');
  expect(passwordConfirmation('a', 'a')).toBe('match');
  expect(passwordConfirmation('a', 'A')).toBe('mismatch');
});
