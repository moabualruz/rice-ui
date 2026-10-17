import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as shiki from 'shiki';
import { afterEach, expect, test, vi } from 'vitest';
import { Tokens } from './parts';

vi.mock('shiki', async (importOriginal) => {
  const original = await importOriginal<typeof import('shiki')>();
  return { ...original, createHighlighter: vi.fn(original.createHighlighter) };
});

afterEach(() => vi.clearAllMocks());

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
  expect(await createShikiHighlighter({ tokenizeTimeLimit: 30_000 })(lines, 'typescript')).toEqual(result);
});

test('a language shiki does not know leaves the code plain', async () => {
  expect(await createShikiHighlighter()(['x = 1'], 'not-a-language')).toBeUndefined();
});

test('a real exhausted grammar budget falls back to escaped plain text', async () => {
  const source = '<script>alert("injection")</script>';
  const result = await createShikiHighlighter({ tokenizeTimeLimit: 0.001 })([source.repeat(100)], 'typescript');
  expect(result).toBeUndefined();
  const html = renderToStaticMarkup(createElement(Tokens, { tokens: result?.[0], text: source }));
  expect(html).toBe('&lt;script&gt;alert(&quot;injection&quot;)&lt;/script&gt;');
  expect(html).not.toContain('<script>');
});

test('oversized input stays plain without loading a grammar', async () => {
  const load = vi.mocked(shiki.createHighlighter);
  expect(await createShikiHighlighter()(['x'.repeat(2_000_000)], 'typescript')).toBeUndefined();
  expect(load).not.toHaveBeenCalled();
});

test('partial tokens, mismatched line counts and tokenizer errors all stay plain', async () => {
  const codeToTokens = vi.fn();
  vi.mocked(shiki.createHighlighter).mockResolvedValueOnce({
    getLoadedLanguages: () => ['typescript'],
    codeToTokens,
  } as unknown as Awaited<ReturnType<typeof shiki.createHighlighter>>);
  const highlight = createShikiHighlighter({ tokenizeTimeLimit: Number.NaN });
  codeToTokens.mockReturnValueOnce({ tokens: [] });
  expect(await highlight(['const n = 1'], 'typescript')).toBeUndefined();
  codeToTokens.mockReturnValueOnce({ tokens: [[{ content: 'const ' }]] });
  expect(await highlight(['const n = 1'], 'typescript')).toBeUndefined();
  codeToTokens.mockImplementationOnce(() => {
    throw new TypeError('partial token startIndex');
  });
  expect(await highlight(['const n = 1'], 'typescript')).toBeUndefined();
});

test('a missing optional highlighter dependency leaves the source plain', async () => {
  vi.mocked(shiki.createHighlighter).mockRejectedValueOnce(new Error('unavailable'));
  expect(await createShikiHighlighter({ langs: ['typescript'] })(['const n = 1'], 'typescript')).toBeUndefined();
});
