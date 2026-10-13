// The diff model (ticket rice-ui-v1/21), headless: a unified patch, or a before and an after text, as files, hunks and
// lines with the old and new line numbers and a stable anchor for each line. The web Diff and the native Diff read it, so
// both show the same lines with the same labels. It never applies a patch: viewing is all this package does; applying,
// freezing and approving are product wiring (a per hunk controls slot in the components).
//
// Built on `diff` 9.0.0 (BSD-3-Clause): parsePatch for patch text, structuredPatch for before and after. A patch the
// parser rejects is a ViewerError with code `invalid-patch`; input over the stated bound is `input-too-large`.

import { parsePatch, structuredPatch } from 'diff';

import { ViewerError } from './viewerText.js';

export type DiffLineKind = 'context' | 'add' | 'remove' | 'note';

export type DiffLine = {
  kind: DiffLineKind;
  /** The line without its leading patch marker. A note is the text after the backslash ("No newline at end of file"). */
  text: string;
  /** The line number in the old text; absent for an added line and for a note. */
  oldLine?: number;
  /** The line number in the new text; absent for a removed line and for a note. */
  newLine?: number;
  /** A stable id for a link to this line: see lineAnchor. */
  anchor: string;
};

export type DiffHunk = {
  /** Position in its file, from 0. */
  index: number;
  /** "@@ -12,5 +12,7 @@" built from the numbers, so it is right even when the patch text had a section heading. */
  header: string;
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: DiffLine[];
  added: number;
  removed: number;
};

export type DiffFile = {
  /** Position in the patch, from 0. */
  index: number;
  oldName?: string;
  newName?: string;
  hunks: DiffHunk[];
  added: number;
  removed: number;
};

export type DiffModel = { files: DiffFile[]; added: number; removed: number; hunks: number; lines: number };

export type DiffInput = { patch: string; maxChars?: number } | { before: string; after: string; oldName?: string; newName?: string; context?: number; maxChars?: number };

/** The default bound on the input, in characters (patch text, or before and after together). */
export const DEFAULT_MAX_DIFF_CHARS = 20_000_000;

/**
 * lineAnchor is the id of one diff line: `diff-f0-R12` is line 12 of the new side of the first file, `diff-f0-L9` line 9
 * of the old side. A context line has both; the new side is the one a link to a context line uses.
 */
export function lineAnchor(file: number, side: 'old' | 'new', line: number): string {
  return `diff-f${file}-${side === 'old' ? 'L' : 'R'}${line}`;
}

const ANCHOR = /^#?diff-f(\d+)-([LR])(\d+)$/;

/** parseAnchor reads an id (with or without the leading #) made by lineAnchor. */
export function parseAnchor(value: string): { file: number; side: 'old' | 'new'; line: number } | undefined {
  const m = ANCHOR.exec(value);
  if (!m) return undefined;
  return { file: Number(m[1]), side: m[2] === 'L' ? 'old' : 'new', line: Number(m[3]) };
}

const hunkHeader = (h: { oldStart: number; oldLines: number; newStart: number; newLines: number }) => `@@ -${h.oldStart},${h.oldLines} +${h.newStart},${h.newLines} @@`;

type RawHunk = { oldStart: number; oldLines: number; newStart: number; newLines: number; lines: string[] };
type RawFile = { oldFileName?: string; newFileName?: string; hunks: RawHunk[] };

function buildFile(raw: RawFile, index: number): DiffFile {
  const hunks: DiffHunk[] = raw.hunks.map((h, hunkIndex) => {
    let oldLine = h.oldStart;
    let newLine = h.newStart;
    let added = 0;
    let removed = 0;
    const lines: DiffLine[] = h.lines.map((line) => {
      const marker = line[0];
      const text = line.slice(1);
      if (marker === '+') {
        added++;
        return { kind: 'add', text, newLine, anchor: lineAnchor(index, 'new', newLine++) };
      }
      if (marker === '-') {
        removed++;
        return { kind: 'remove', text, oldLine, anchor: lineAnchor(index, 'old', oldLine++) };
      }
      if (marker === '\\') return { kind: 'note', text: text.trim(), anchor: `diff-f${index}-h${hunkIndex}-note` };
      return { kind: 'context', text, oldLine: oldLine++, newLine, anchor: lineAnchor(index, 'new', newLine++) };
    });
    return { index: hunkIndex, header: hunkHeader(h), oldStart: h.oldStart, oldLines: h.oldLines, newStart: h.newStart, newLines: h.newLines, lines, added, removed };
  });
  const file: DiffFile = { index, hunks, added: hunks.reduce((a, h) => a + h.added, 0), removed: hunks.reduce((a, h) => a + h.removed, 0) };
  if (raw.oldFileName) file.oldName = raw.oldFileName;
  if (raw.newFileName) file.newName = raw.newFileName;
  return file;
}

function summarize(files: DiffFile[]): DiffModel {
  return {
    files,
    added: files.reduce((a, f) => a + f.added, 0),
    removed: files.reduce((a, f) => a + f.removed, 0),
    hunks: files.reduce((a, f) => a + f.hunks.length, 0),
    lines: files.reduce((a, f) => a + f.hunks.reduce((b, h) => b + h.lines.length, 0), 0),
  };
}

/** buildDiff reads a unified patch, or compares two texts. It throws ViewerError (invalid-patch, input-too-large) and nothing else. */
export function buildDiff(input: DiffInput): DiffModel {
  const maxChars = input.maxChars ?? DEFAULT_MAX_DIFF_CHARS;
  if ('patch' in input) {
    if (input.patch.length > maxChars) throw new ViewerError('input-too-large', `the patch has ${input.patch.length} characters; the limit is ${maxChars}`);
    let parsed: RawFile[];
    try {
      parsed = parsePatch(input.patch) as RawFile[];
    } catch (error) {
      throw new ViewerError('invalid-patch', error instanceof Error ? error.message : 'the patch could not be read');
    }
    const files = parsed.filter((f) => f.hunks.length > 0).map(buildFile);
    if (files.length === 0 && input.patch.trim() !== '' && !/^(---|\+\+\+|diff |Index:|@@)/m.test(input.patch)) {
      throw new ViewerError('invalid-patch', 'the text is not a unified patch');
    }
    return summarize(files);
  }
  if (input.before.length + input.after.length > maxChars)
    throw new ViewerError('input-too-large', `the texts have ${input.before.length + input.after.length} characters; the limit is ${maxChars}`);
  const patch = structuredPatch(input.oldName ?? 'before', input.newName ?? 'after', input.before, input.after, undefined, undefined, { context: input.context ?? 3 });
  return summarize(patch.hunks.length === 0 ? [] : [buildFile(patch as RawFile, 0)]);
}

/** One row of the side by side layout: a removed line faces the added line that replaced it; a lone line faces nothing. */
export type SplitRow = { left?: DiffLine; right?: DiffLine; note?: DiffLine };

/** splitRows lays a hunk out in two columns. A run of removed lines is paired with the run of added lines that follows it. */
export function splitRows(hunk: DiffHunk): SplitRow[] {
  const rows: SplitRow[] = [];
  let removed: DiffLine[] = [];
  let added: DiffLine[] = [];
  const flush = () => {
    const n = Math.max(removed.length, added.length);
    for (let i = 0; i < n; i++) rows.push({ left: removed[i], right: added[i] });
    removed = [];
    added = [];
  };
  for (const line of hunk.lines) {
    if (line.kind === 'remove') {
      if (added.length > 0) flush();
      removed.push(line);
    } else if (line.kind === 'add') added.push(line);
    else {
      flush();
      if (line.kind === 'note') rows.push({ note: line });
      else rows.push({ left: line, right: line });
    }
  }
  flush();
  return rows;
}

export type DiffLabels = {
  added: string;
  removed: string;
  context: string;
  /** "Added line 12" */
  addedLine: (line: number) => string;
  removedLine: (line: number) => string;
  contextLine: (line: number) => string;
  hunk: (index: number, total: number, header: string) => string;
  /** "3 added, 1 removed" */
  stats: (added: number, removed: number) => string;
  file: (name: string) => string;
  noChanges: string;
  noNewline: string;
  charactersHidden: (count: number) => string;
  nextHunk: string;
  previousHunk: string;
  unified: string;
  split: string;
  mode: string;
  copy: string;
};

export const defaultDiffLabels: DiffLabels = {
  added: 'Added',
  removed: 'Removed',
  context: 'Unchanged',
  addedLine: (line) => `Added line ${line}`,
  removedLine: (line) => `Removed line ${line}`,
  contextLine: (line) => `Unchanged line ${line}`,
  hunk: (index, total, header) => `Change ${index} of ${total}: ${header}`,
  stats: (added, removed) => `${added} added, ${removed} removed`,
  file: (name) => `File ${name}`,
  noChanges: 'No changes',
  noNewline: 'No newline at end of file',
  charactersHidden: (count) => `${count} more characters not shown`,
  nextHunk: 'Next change',
  previousHunk: 'Previous change',
  unified: 'Unified',
  split: 'Split',
  mode: 'Layout',
  copy: 'Copy line',
};

/** describeLine is the accessible name of one line: what happened to it (added, removed, unchanged), its number and its text. */
export function describeLine(line: DiffLine, labels: DiffLabels = defaultDiffLabels): string {
  if (line.kind === 'note') return line.text;
  if (line.kind === 'add') return `${labels.addedLine(line.newLine ?? 0)}: ${line.text}`;
  if (line.kind === 'remove') return `${labels.removedLine(line.oldLine ?? 0)}: ${line.text}`;
  return `${labels.contextLine(line.newLine ?? 0)}: ${line.text}`;
}
