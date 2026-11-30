import { expect, test } from 'vitest';

import { avatarInitials, avatarMetrics } from './initials';

test('initials come from the first and last word, upper cased', () => {
  expect(avatarInitials('ada lovelace')).toBe('AL');
  expect(avatarInitials('Grace Brewster Murray Hopper')).toBe('GH');
  expect(avatarInitials('  Plato  ')).toBe('P');
  expect(avatarInitials('(dr.) ada  "lovelace"')).toBe('DL');
});

test('Arabic initials drop harakat, a tatweel counts as a word break, and two letters stay apart with a zero width non-joiner', () => {
  expect(avatarInitials('مُحَمَّد علي')).toBe('م\u200cع');
  expect(avatarInitials('عـلي')).toBe('ع\u200cل');
  expect(avatarInitials('عَلي')).toBe('ع');
});

test('Latin initials keep their combining marks', () => {
  expect(avatarInitials('e\u0301mile zola')).toBe('ÉZ');
});

test('a name without a letter, or no name, has no initials', () => {
  for (const name of [undefined, null, '', '   ', '123 456', '\u200b']) expect(avatarInitials(name)).toBeUndefined();
});

test('avatar metrics scale with the diameter', () => {
  expect(avatarMetrics(120)).toEqual({ fontSize: 43, lineHeight: 54, glyph: 60 });
  expect(avatarMetrics(40)).toEqual({ fontSize: 14, lineHeight: 18, glyph: 20 });
});
