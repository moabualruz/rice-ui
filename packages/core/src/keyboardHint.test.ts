import { expect, test } from 'vitest';

import { type KeyboardHintProps, keyboardHintView } from './contractsEntry.js';
import { ShortcutError } from './shortcuts.js';

const spoken = { apple: 'Command K', other: 'Control K' };
const base: KeyboardHintProps = { shortcut: 'Mod+K', platform: 'other', spoken };

test('only evidence of a physical keyboard shows a hint; the default is unknown', () => {
  expect(keyboardHintView(base)).toBeNull();
  expect(keyboardHintView({ ...base, evidence: 'unknown' })).toBeNull();
  expect(keyboardHintView({ ...base, evidence: 'touch' })).toBeNull();
  expect(keyboardHintView({ ...base, evidence: 'physical' })).toEqual({ caps: ['Ctrl+K'], spoken: 'Control K' });
});

test('the platform picks the key caps and the spoken text together', () => {
  expect(keyboardHintView({ ...base, platform: 'apple', evidence: 'physical' })).toEqual({ caps: ['⌘K'], spoken: 'Command K' });
});

test('a sequence has one cap per chord and adds no English word', () => {
  const words = { apple: 'G ثم F', other: 'G ثم F' };
  expect(keyboardHintView({ ...base, shortcut: 'G F', spoken: words, evidence: 'physical' })).toEqual({ caps: ['G', 'F'], spoken: 'G ثم F' });
});

test('a hint with no spoken text for its platform stays hidden, and an invalid shortcut is refused', () => {
  expect(keyboardHintView({ ...base, spoken: { apple: 'Command K', other: ' ' }, evidence: 'physical' })).toBeNull();
  expect(() => keyboardHintView({ ...base, shortcut: 'A+B', evidence: 'physical' })).toThrow(ShortcutError);
});
