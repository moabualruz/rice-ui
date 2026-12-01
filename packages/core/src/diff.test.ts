import { expect, test } from 'vitest';

import { buildDiff, defaultDiffLabels, describeLine, lineAnchor, parseAnchor, splitRows } from './diff';
import { ViewerError } from './viewerText';

const PATCH = `diff --git a/src/a.ts b/src/a.ts
index 1111111..2222222 100644
--- a/src/a.ts
+++ b/src/a.ts
@@ -1,5 +1,6 @@
 one
-two
+TWO
+two and a half
 three
 four
 five
@@ -20,3 +21,3 @@
 twenty
-twenty one
+twenty-one
 twenty two
\\ No newline at end of file
`;

test('a unified patch becomes files, hunks and lines with old and new numbers', () => {
  const model = buildDiff({ patch: PATCH });
  expect(model).toMatchObject({ added: 3, removed: 2, hunks: 2 });
  const [file] = model.files;
  expect(file).toMatchObject({ index: 0, oldName: 'a/src/a.ts', newName: 'b/src/a.ts', added: 3, removed: 2 });
  const [first, second] = file?.hunks ?? [];
  expect(first?.header).toBe('@@ -1,5 +1,6 @@');
  expect(first?.lines.map((l) => [l.kind, l.oldLine, l.newLine, l.text])).toEqual([
    ['context', 1, 1, 'one'],
    ['remove', 2, undefined, 'two'],
    ['add', undefined, 2, 'TWO'],
    ['add', undefined, 3, 'two and a half'],
    ['context', 3, 4, 'three'],
    ['context', 4, 5, 'four'],
    ['context', 5, 6, 'five'],
  ]);
  expect(second?.lines.at(-1)).toMatchObject({ kind: 'note', text: 'No newline at end of file' });
});

test('before and after produce the same model as the patch of the same change', () => {
  const before = 'a\nb\nc\nd\ne\nf\ng\nh\n';
  const after = 'a\nb\nC\nd\ne\nf\ng\nh\ni\n';
  const model = buildDiff({ before, after, oldName: 'x.txt', newName: 'x.txt' });
  expect(model).toMatchObject({ added: 2, removed: 1 });
  expect(model.files[0]?.hunks[0]?.lines.filter((l) => l.kind !== 'context').map((l) => `${l.kind}:${l.text}`)).toEqual(['remove:c', 'add:C', 'add:i']);
  expect(buildDiff({ before: 'same\n', after: 'same\n' })).toMatchObject({ files: [], added: 0, removed: 0 });
});

test('every line has a unique stable anchor that parseAnchor reads back', () => {
  const model = buildDiff({ patch: PATCH });
  const anchors = model.files[0]?.hunks.flatMap((h) => h.lines.filter((l) => l.kind !== 'note').map((l) => l.anchor)) ?? [];
  expect(new Set(anchors).size).toBe(anchors.length);
  expect(lineAnchor(0, 'new', 12)).toBe('diff-f0-R12');
  expect(lineAnchor(2, 'old', 9)).toBe('diff-f2-L9');
  expect(parseAnchor('#diff-f2-L9')).toEqual({ file: 2, side: 'old', line: 9 });
  expect(parseAnchor('diff-f0-R12')).toEqual({ file: 0, side: 'new', line: 12 });
  for (const bad of ['', 'L12', 'diff-f-R1', 'diff-f0-X1', '#diff-f0-R']) expect(parseAnchor(bad), bad).toBeUndefined();
});

test('split rows pair a removed run with the added run that follows, and a lone line faces nothing', () => {
  const hunk = buildDiff({ patch: PATCH }).files[0]?.hunks[0];
  if (!hunk) throw new Error('no hunk');
  const rows = splitRows(hunk).map((r) => [r.left?.kind, r.left?.text, r.right?.kind, r.right?.text]);
  expect(rows).toEqual([
    ['context', 'one', 'context', 'one'],
    ['remove', 'two', 'add', 'TWO'],
    [undefined, undefined, 'add', 'two and a half'],
    ['context', 'three', 'context', 'three'],
    ['context', 'four', 'context', 'four'],
    ['context', 'five', 'context', 'five'],
  ]);
  const note = splitRows(buildDiff({ patch: PATCH }).files[0]?.hunks[1] ?? hunk).at(-1);
  expect(note?.note?.text).toBe('No newline at end of file');
});

test('describeLine says what happened to a line in words, not only by marker or color', () => {
  const lines = buildDiff({ patch: PATCH }).files[0]?.hunks[0]?.lines ?? [];
  expect(lines.map((l) => describeLine(l)).slice(0, 3)).toEqual(['Unchanged line 1: one', 'Removed line 2: two', 'Added line 2: TWO']);
  expect(describeLine(lines[1] as never, { ...defaultDiffLabels, removedLine: (n) => `Supprimee ${n}` })).toBe('Supprimee 2: two');
});

test.each([
  ['prose', 'this is not a patch at all'],
  ['a hunk with a bad count', '--- a\n+++ b\n@@ -1,5 +1,5 @@\n one\n'],
  ['a line without a marker in a hunk', '--- a\n+++ b\n@@ -1,2 +1,2 @@\n one\nxtwo\n'],
])('%s is an invalid-patch ViewerError', (_name, patch) => {
  try {
    buildDiff({ patch });
    throw new Error('did not throw');
  } catch (error) {
    expect(error).toBeInstanceOf(ViewerError);
    expect((error as ViewerError).code).toBe('invalid-patch');
  }
});

test('empty input is an empty diff, and input over the bound is input-too-large', () => {
  expect(buildDiff({ patch: '' }).files).toEqual([]);
  expect(() => buildDiff({ patch: PATCH, maxChars: 10 })).toThrowError(expect.objectContaining({ code: 'input-too-large' }));
  expect(() => buildDiff({ before: 'aaaa', after: 'bbbb', maxChars: 4 })).toThrowError(expect.objectContaining({ code: 'input-too-large' }));
});

test('a 5,000 line change is built quickly and keeps every line', () => {
  const before = Array.from({ length: 5000 }, (_, i) => `line ${i}`).join('\n');
  const after = Array.from({ length: 5000 }, (_, i) => (i % 7 === 0 ? `line ${i} changed` : `line ${i}`)).join('\n');
  // Shared-runner scheduling is not compute work; preserve the 2 s budget for the CPU this build uses. Thread CPU, because
  // Vitest runs files on worker threads and process CPU would also count the other files running beside this one.
  const started = process.threadCpuUsage();
  const model = buildDiff({ before, after, context: 3 });
  const cpu = process.threadCpuUsage(started);
  expect((cpu.user + cpu.system) / 1000).toBeLessThan(2000);
  expect(model.removed).toBe(Math.ceil(5000 / 7));
  expect(model.added).toBe(model.removed);
  expect(model.lines).toBeGreaterThan(5000);
});

test('hostile text stays text: markup, scripts and control characters are lines like any other', () => {
  const model = buildDiff({ before: 'ok\n', after: '<img src=x onerror=alert(1)>\n<script>alert(1)</script>\n\u202eevil\n' });
  expect(model.files[0]?.hunks[0]?.lines.filter((l) => l.kind === 'add').map((l) => l.text)).toEqual(['<img src=x onerror=alert(1)>', '<script>alert(1)</script>', '\u202eevil']);
});
