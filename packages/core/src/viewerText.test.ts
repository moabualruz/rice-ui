import { expect, test } from 'vitest';

import { clip, decodeUtf8, hasHidden, neutralize, safeLine } from './viewerText';

test('bidirectional controls, zero width characters and control characters become visible markers', () => {
  expect(neutralize('admin\u202e\u2066txt')).toBe('admin<U+202E><U+2066>txt');
  expect(neutralize('a\u200bb\u200dc\ufeffd')).toBe('a<U+200B>b<U+200D>c<U+FEFF>d');
  expect(neutralize('x\u0000y\u001bz\u007f')).toBe('x<U+0000>y<U+001B>z<U+007F>');
  expect(neutralize('c1\u009b')).toBe('c1<U+009B>');
});

test('tabs, ordinary text and well formed surrogate pairs are left alone; a lone surrogate is marked', () => {
  expect(neutralize('a\tb é \u{1f600} ال')).toBe('a\tb é \u{1f600} ال');
  expect(neutralize('x\ud83dy')).toBe('x<U+D83D>y');
  expect(neutralize('x\ude00y')).toBe('x<U+DE00>y');
  expect(hasHidden('plain')).toBe(false);
  expect(hasHidden('a\u202eb')).toBe(true);
  expect(hasHidden('a\u202eb')).toBe(true);
});

test('clip never cuts a surrogate pair and reports what it left out', () => {
  expect(clip('abcdef', 3)).toEqual({ text: 'abc', hidden: 3 });
  expect(clip('abc', 3)).toEqual({ text: 'abc', hidden: 0 });
  expect(clip('ab\u{1f600}cd', 3)).toEqual({ text: 'ab', hidden: 4 });
  expect(clip('abc', 0)).toEqual({ text: '', hidden: 3 });
});

test('safeLine bounds and neutralizes in that order', () => {
  expect(safeLine('a\u202eb'.padEnd(10, 'x'), 4)).toEqual({ text: 'a<U+202E>bx', hidden: 6 });
});

test('malformed UTF-8 decodes with replacement characters and is counted, never thrown', () => {
  const bytes = new Uint8Array([0x6f, 0x6b, 0xff, 0xfe, 0x20, 0xc3, 0x28, 0xe2, 0x82]);
  const decoded = decodeUtf8(bytes);
  expect(decoded.text.startsWith('ok')).toBe(true);
  expect(decoded.replaced).toBeGreaterThanOrEqual(4);
  expect(decodeUtf8(new TextEncoder().encode('héllo'))).toEqual({ text: 'héllo', replaced: 0 });
});
