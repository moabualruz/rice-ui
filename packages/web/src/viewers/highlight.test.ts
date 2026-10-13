import { expect, test } from 'vitest';

import { createShikiHighlighter, kindOfScopes } from './highlight';

test('the most specific scope with a kind decides', () => {
  expect(kindOfScopes(['source.ts', 'comment.line.double-slash.ts'])).toBe('comment');
  expect(kindOfScopes(['source.ts', 'string.quoted.single.ts', 'punctuation.definition.string.begin.ts'])).toBe('string');
  expect(kindOfScopes(['source.ts', 'constant.numeric.decimal.ts'])).toBe('number');
  expect(kindOfScopes(['source.ts', 'storage.type.ts'])).toBe('keyword');
  expect(kindOfScopes(['source.ts', 'meta.function-call.ts', 'entity.name.function.ts'])).toBe('name');
  expect(kindOfScopes(['source.ts', 'meta.block.ts'])).toBeUndefined();
  expect(kindOfScopes([])).toBeUndefined();
});

test('TypeScript lines become tokens of the five kinds, with the text intact', async () => {
  const highlight = createShikiHighlighter();
  const lines = ['const answer = 42; // the answer', 'export function greet(name: string) {', "  return 'hi ' + name;", '}'];
  const result = await highlight(lines, 'typescript');
  expect(result).toBeDefined();
  expect(result?.map((line) => line.map((t) => t.text).join(''))).toEqual(lines);
  const kinds = new Set(result?.flat().map((t) => t.kind));
  for (const kind of ['keyword', 'number', 'comment', 'string', 'name'] as const) expect(kinds.has(kind), kind).toBe(true);
  expect(result?.[0]?.find((t) => t.text === 'const')?.kind).toBe('keyword');
  expect(result?.[0]?.find((t) => t.text.includes('42'))?.kind).toBe('number');
}, 20_000);

test('a language shiki does not know leaves the code plain', async () => {
  expect(await createShikiHighlighter()(['x = 1'], 'not-a-language')).toBeUndefined();
});
