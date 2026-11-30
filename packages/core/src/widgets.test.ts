import { expect, test, vi } from 'vitest';

import { addTags, checkJson, copyText, formatJson, initials } from './widgets';

test('copyText reports copied, failed and unavailable, and never throws', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  expect(await copyText('sk-1', { writeText })).toBe('copied');
  expect(writeText).toHaveBeenCalledWith('sk-1');
  expect(await copyText('sk-1', { writeText: vi.fn().mockRejectedValue(new Error('denied')) })).toBe('failed');
  expect(await copyText('sk-1', undefined)).toBe('unavailable');
  expect(await copyText('sk-1', {} as never)).toBe('unavailable');
});

test('initials take the first letter of the first words', () => {
  expect(initials('Ada Lovelace')).toBe('AL');
  expect(initials('  grace   brewster murray hopper ')).toBe('GB');
  expect(initials('ops.team@example', 3)).toBe('OTE');
  expect(initials('émile')).toBe('É');
  expect(initials('')).toBe('');
});

test('addTags splits, trims, dedupes and reports each refused value', () => {
  expect(addTags(['alpha'], ' beta, gamma\nAlpha ,, ')).toEqual({ tags: ['alpha', 'beta', 'gamma'], rejected: [{ value: 'Alpha', reason: 'duplicate' }] });
  expect(addTags([], 'a,b,c', { max: 2 })).toEqual({ tags: ['a', 'b'], rejected: [{ value: 'c', reason: 'limit' }] });
  expect(addTags([], 'abcd', { maxLength: 3 }).rejected).toEqual([{ value: 'abcd', reason: 'too-long' }]);
  expect(addTags(['A'], 'a; b', { separators: [';'], caseSensitive: true }).tags).toEqual(['A', 'a', 'b']);
  expect(addTags([], '   ')).toEqual({ tags: [], rejected: [] });
});

test('checkJson returns the value or a positioned message; formatJson pretty-prints or returns null', () => {
  expect(checkJson('{"a":1}')).toEqual({ ok: true, value: { a: 1 } });
  const bad = checkJson('{\n  "a": 1,\n}');
  expect(bad.ok).toBe(false);
  if (!bad.ok) {
    expect(bad.message.length).toBeGreaterThan(0);
    expect(bad.line).toBeGreaterThanOrEqual(1);
    expect(bad.column).toBeGreaterThanOrEqual(1);
  }
  expect(formatJson('{"a":[1,2]}')).toBe('{\n  "a": [\n    1,\n    2\n  ]\n}');
  expect(formatJson('{"a":1}', 0)).toBe('{"a":1}');
  expect(formatJson('{')).toBeNull();
});

test('error positions are read from the offset form, the line and column form, or default to the start', () => {
  const parse = vi.spyOn(JSON, 'parse');
  parse.mockImplementationOnce(() => {
    throw new SyntaxError('Unexpected token at position 4');
  });
  expect(checkJson('{\n "x')).toMatchObject({ ok: false, line: 2, column: 3 });
  parse.mockImplementationOnce(() => {
    throw new SyntaxError('Bad thing at line 3 column 7');
  });
  expect(checkJson('x')).toMatchObject({ line: 3, column: 7 });
  parse.mockImplementationOnce(() => {
    throw 'odd';
  });
  expect(checkJson('x')).toEqual({ ok: false, message: 'odd', line: 1, column: 1 });
  parse.mockRestore();
});

test('safeUrl keeps relative and allowed URLs and drops script, data, protocol-relative and control-character URLs', async () => {
  const { safeUrl, SAFE_URL_PROTOCOLS } = await import('./widgets');
  expect(SAFE_URL_PROTOCOLS).toContain('https:');
  for (const ok of ['https://example.com/a', 'HTTP://example.com', 'mailto:ops@example.com', '/docs', 'docs/a.md', '#top', '?q=1']) expect(safeUrl(ok), ok).toBe(ok);
  for (const bad of [
    'javascript:alert(1)',
    ' JavaScript:alert(1)',
    'data:text/html,x',
    'vbscript:x',
    'file:///etc/passwd',
    '//evil.example',
    'java\tscript:x',
    '',
    null,
    undefined,
  ])
    expect(safeUrl(bad as string), String(bad)).toBeNull();
  expect(safeUrl('ftp://example.com/f', ['ftp:'])).toBe('ftp://example.com/f');
});

test('formatJson keeps every number literal and string exactly as written', () => {
  expect(formatJson('{"id":9007199254740993,"big":1e400,"neg":-0.10}')).toBe('{\n  "id": 9007199254740993,\n  "big": 1e400,\n  "neg": -0.10\n}');
  expect(formatJson('["a\\"b\\\\c\\u00e9\\n", "é 🔑", "x:y,{z}"]')).toBe('[\n  "a\\"b\\\\c\\u00e9\\n",\n  "é 🔑",\n  "x:y,{z}"\n]');
  expect(formatJson(' { "e" : { } , "a" : [ ] , "n" : [ null , true , false ] } ')).toBe('{\n  "e": {},\n  "a": [],\n  "n": [\n    null,\n    true,\n    false\n  ]\n}');
  expect(formatJson('"plain"')).toBe('"plain"');
  expect(formatJson('12345678901234567890', 4)).toBe('12345678901234567890');
});

test('formatJson indents like JSON.stringify: a number is clamped to 0..10 and a string is cut to 10 characters', () => {
  const text = '{"a":[1,{"b":null}],"c":"x"}';
  for (const indent of [0, 1, 2, 10, 11, 1e9, Number.POSITIVE_INFINITY, -1, Number.NEGATIVE_INFINITY, Number.NaN, 2.7, '\t', '--', '', 'abcdefghijkl'])
    expect(formatJson(text, indent), String(indent)).toBe(JSON.stringify(JSON.parse(text), null, indent));
  expect(formatJson(text, 11)).toContain('\n          "a"');
  expect(formatJson(text, 'abcdefghijkl')).toContain('\nabcdefghij"a"');
});
