import { expect, test } from 'vitest';

import { highlightSpans, isAtEnd, logAnchor, matchRanges, parseLogAnchor, parseLogLine, plainLogText, rowWindow, searchLines, splitLogText, stripControlSequences } from './logs';

const E = '\u001b';

test('SGR colors and styles become spans; the text is unchanged', () => {
  const { spans, plain, hidden } = parseLogLine(`plain ${E}[1;31merror${E}[0m ${E}[92mok${E}[39m ${E}[2mdim${E}[22m ${E}[3;4mfine${E}[0m`);
  expect(plain).toBe('plain error ok dim fine');
  expect(hidden).toBe(0);
  expect(spans.find((s) => s.text === 'error')).toMatchObject({ color: 'red', bold: true });
  expect(spans.find((s) => s.text === 'ok')).toMatchObject({ color: 'green', bright: true });
  expect(spans.find((s) => s.text === 'dim')).toMatchObject({ dim: true });
  expect(spans.find((s) => s.text === 'fine')).toMatchObject({ italic: true, underline: true });
  expect(spans.find((s) => s.text === 'plain ')).toEqual({ text: 'plain ' });
});

test('256 colors below 16 keep their hue; the rest, true colors and every background are dropped with the text kept', () => {
  const { spans } = parseLogLine(`${E}[38;5;2mg${E}[0m${E}[38;5;12mb${E}[0m${E}[38;5;196mx${E}[0m${E}[38;2;1;2;3mt${E}[0m${E}[41mbg${E}[0m`);
  expect(spans.find((s) => s.text === 'g')).toMatchObject({ color: 'green' });
  expect(spans.find((s) => s.text === 'b')).toMatchObject({ color: 'blue', bright: true });
  for (const text of ['x', 't', 'bg']) expect(spans.find((s) => s.text === text)?.color, text).toBeUndefined();
  expect(spans.map((s) => s.text).join('')).toBe('gbxtbg');
});

test('reverse video is a flag, not a color pair, so it cannot make text unreadable', () => {
  const { spans } = parseLogLine(`${E}[7minv${E}[27m`);
  expect(spans[0]).toEqual({ text: 'inv', inverse: true });
});

test('every other terminal control sequence is removed: cursor, erase, title, hyperlink, device query, charset', () => {
  const hostile = [
    `a${E}[2Jb`,
    `a${E}[10;20Hb`,
    `a${E}[?25lb`,
    `a${E}]0;owned title\u0007b`,
    `a${E}]8;;https://evil.example\u0007b${E}]8;;\u0007`,
    `a${E}]52;c;ZXZpbA==${E}\\b`,
    `a${E}Pq#0;2;0;0;0${E}\\b`,
    `a${E}(Bb`,
    `a${E}cb`,
    `a${E}[6nb`,
    `a${E}[?1000;1006hb`,
    `a${E}[?25mb`,
  ];
  for (const line of hostile) {
    const { plain, spans } = parseLogLine(line);
    expect(plain.includes(E), line).toBe(false);
    expect(plain.startsWith('a'), line).toBe(true);
    expect(JSON.stringify(spans), line).not.toMatch(/evil|owned|ZXZp|0;0;0/);
  }
  expect(parseLogLine(`a${E}[2Jb`).plain).toBe('ab');
  expect(parseLogLine(`a${E}[?25mb`).plain).toBe('ab');
  expect(stripControlSequences(`${E}[31mred${E}[0m`)).toBe(`${E}[31mred${E}[0m`);
  expect(stripControlSequences(`x${E}`)).toBe('x');
});

test('a carriage return rewinds the line, a backspace erases, a bell is silent', () => {
  expect(parseLogLine('10%\r20%\r100%').plain).toBe('100%');
  expect(parseLogLine('done\r').plain).toBe('done');
  expect(parseLogLine('abc\b\bX').plain).toBe('aX');
  expect(parseLogLine('ding\u0007').plain).toBe('ding');
  expect(plainLogText(`${E}[31mred${E}[0m`)).toBe('red');
  expect(plainLogText('plain')).toBe('plain');
});

test('adversarial text is neutralized in the spans', () => {
  const { plain } = parseLogLine(`user\u202eexe.txt <script>alert(1)</script> \u0000`);
  expect(plain).toBe('user<U+202E>exe.txt <script>alert(1)</script> <U+0000>');
});

test('a giant line is bounded and says how much it left out, without scanning all of it twice', () => {
  const giant = `${E}[31m${'x'.repeat(5_000_000)}${E}[0m`;
  const started = performance.now();
  const { plain, hidden } = parseLogLine(giant, { maxChars: 100 });
  expect(plain).toHaveLength(100);
  expect(hidden).toBeGreaterThan(4_000_000);
  expect(performance.now() - started).toBeLessThan(500);
  expect(parseLogLine('short', { maxChars: 100 }).hidden).toBe(0);
});

test('an unterminated sequence flood stays linear', () => {
  const flood = `${E}]`.repeat(50_000);
  const started = performance.now();
  parseLogLine(flood);
  expect(performance.now() - started).toBeLessThan(1000);
});

test('splitLogText handles LF, CRLF and a final newline', () => {
  expect(splitLogText('a\nb\r\nc\n')).toEqual(['a', 'b', 'c']);
  expect(splitLogText('a\n\nb')).toEqual(['a', '', 'b']);
  expect(splitLogText('')).toEqual([]);
});

test('search finds lines by their plain text, ignoring sequences, and marks the matching pieces of spans', () => {
  const lines = ['start', `${E}[31mERROR${E}[0m disk full`, 'ok', 'error again'];
  expect(searchLines(lines, 'error')).toEqual([1, 3]);
  expect(searchLines(lines, 'error', { caseSensitive: true })).toEqual([3]);
  expect(searchLines(lines, '')).toEqual([]);
  expect(matchRanges('aaaa', 'aa')).toEqual([
    [0, 2],
    [2, 4],
  ]);
  const { spans } = parseLogLine(lines[1] as string);
  const marked = highlightSpans(spans, 'or d');
  expect(marked.map((s) => [s.text, s.match === true])).toEqual([
    ['ERR', false],
    ['OR', true],
    [' d', true],
    ['isk full', false],
  ]);
  expect(marked.map((s) => s.text).join('')).toBe('ERROR disk full');
  expect(marked[1]?.color).toBe('red');
  expect(highlightSpans(spans, 'zzz')).toBe(spans);
});

test('line anchors: one line or an inclusive range, in either order', () => {
  expect(logAnchor(120)).toBe('L120');
  expect(parseLogAnchor('#L120')).toEqual({ from: 120, to: 120 });
  expect(parseLogAnchor('L5-L9')).toEqual({ from: 5, to: 9 });
  expect(parseLogAnchor('#L9-L5')).toEqual({ from: 5, to: 9 });
  for (const bad of ['', 'L', 'L0', 'line5', '#L5-', 'L5-L0']) expect(parseLogAnchor(bad), bad).toBeUndefined();
});

test('the end of a scroll position, with a tolerance', () => {
  expect(isAtEnd({ offset: 960, viewport: 40, content: 1000 })).toBe(true);
  expect(isAtEnd({ offset: 958, viewport: 40, content: 1000 })).toBe(true);
  expect(isAtEnd({ offset: 900, viewport: 40, content: 1000 })).toBe(false);
});

test('rowWindow renders the rows in view plus an overscan, clamped to the list', () => {
  expect(rowWindow({ count: 100_000, rowHeight: 20, offset: 0, viewport: 400 })).toEqual({ start: 0, end: 28 });
  expect(rowWindow({ count: 100_000, rowHeight: 20, offset: 10_000, viewport: 400, overscan: 2 })).toEqual({ start: 498, end: 522 });
  expect(rowWindow({ count: 10, rowHeight: 20, offset: 150, viewport: 400 })).toEqual({ start: 0, end: 10 });
  expect(rowWindow({ count: 0, rowHeight: 20, offset: 0, viewport: 400 })).toEqual({ start: 0, end: 0 });
  expect(rowWindow({ count: 5, rowHeight: 20, offset: 0, viewport: 0 })).toEqual({ start: 0, end: 0 });
});

test('a letter that grows in lower case does not move the match', () => {
  expect(matchRanges('İXy İx', 'x')).toEqual([
    [1, 2],
    [5, 6],
  ]);
  expect(highlightSpans([{ text: 'İXy' }], 'x')).toEqual([{ text: 'İ' }, { text: 'X', match: true }, { text: 'y' }]);
  expect(matchRanges('aİ', 'i')).toEqual([[1, 2]]);
});
