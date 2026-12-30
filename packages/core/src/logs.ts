// The log model (ticket rice-ui-v1/21), headless: log text as lines, one line as colored spans, search, line anchors and the
// window arithmetic of a virtualized list. A log is untrusted text from a process the product does not control, so:
//
//  - Only SGR sequences (color and text style) are interpreted, by `anser` 2.3.5 (MIT). Every other terminal control
//    sequence (cursor movement, erase, title and hyperlink OSC, device queries, charset switches) is removed before
//    anser sees the line, because anser passes some of them through as text.
//  - Colors are the 16 named ANSI colors only. 256 and true colors are dropped (the text stays), and background colors
//    are dropped, so a program cannot paint text onto a background the theme did not choose (contrast stays guaranteed).
//    Reverse video becomes a flag the renderer shows with the theme's own foreground and surface.
//  - Text is neutralized (viewerText.ts) and one line is bounded: a line over the limit shows its start and says how
//    many characters it left out.

import Anser from 'anser';

import { clip, DEFAULT_MAX_LINE_CHARS, neutralize } from './viewerText.js';

export type AnsiColor = 'black' | 'red' | 'green' | 'yellow' | 'blue' | 'magenta' | 'cyan' | 'white';

export type AnsiSpan = {
  text: string;
  color?: AnsiColor;
  /** The bright variant of color. */
  bright?: boolean;
  bold?: boolean;
  dim?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  inverse?: boolean;
  /** This span is a search match; set by highlightSpans. */
  match?: boolean;
};

const ESC = '\u001b';
// Any escape sequence: OSC (to BEL or ST), DCS/SOS/PM/APC (to ST), CSI (parameters, intermediates, final) and the short
// forms (ESC c, ESC ( B). A lone ESC at the end of a line is matched by the last alternative.
const SEQUENCE = new RegExp(`${ESC}\\][^\\u0007${ESC}]*(?:\\u0007|${ESC}\\\\)?|${ESC}[PX^_][^${ESC}]*(?:${ESC}\\\\)?|${ESC}\\[[0-?]*[ -/]*[@-~]?|${ESC}[ -/]*[0-~]?`, 'g');
const SGR = new RegExp(`^${ESC}\\[[0-9;:]*m$`);
// BEL is dropped; a backspace erases the character before it, as a terminal shows it.
// biome-ignore lint/suspicious/noControlCharactersInRegex: matching control characters is the purpose
const BELL = /\u0007/g;

/** stripControlSequences removes every terminal control sequence from a line except SGR (ESC [ ... m), BEL, and applies backspaces. */
export function stripControlSequences(line: string): string {
  let out = line.includes(ESC) ? line.replace(SEQUENCE, (m) => (SGR.test(m) ? m : '')) : line;
  out = out.replace(BELL, '');
  if (out.includes('\b')) {
    const chars: string[] = [];
    for (const c of out) {
      if (c === '\b') chars.pop();
      else chars.push(c);
    }
    out = chars.join('');
  }
  return out;
}

/** splitLogText splits log text into lines on LF and CRLF. A final newline does not add an empty line. */
export function splitLogText(text: string): string[] {
  if (text === '') return [];
  const lines = text.split(/\r?\n/);
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

// A carriage return inside a line rewinds the cursor: a progress bar writes "10%\r20%\r100%" and a terminal shows "100%".
function afterCarriageReturn(line: string): string {
  const at = line.lastIndexOf('\r');
  if (at < 0) return line;
  const tail = line.slice(at + 1);
  return tail === '' ? afterCarriageReturn(line.slice(0, at)) : tail;
}

const NAMES: AnsiColor[] = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];
const CLASS = /^ansi-(bright-)?(black|red|green|yellow|blue|magenta|cyan|white)$/;
const PALETTE = /^ansi-palette-(\d+)$/;

function colorOf(cls: string | null | undefined): { color: AnsiColor; bright: boolean } | undefined {
  if (!cls) return undefined;
  const m = CLASS.exec(cls);
  if (m) return { color: m[2] as AnsiColor, bright: m[1] !== undefined };
  const p = PALETTE.exec(cls);
  if (p && Number(p[1]) < 16) {
    const n = Number(p[1]);
    return { color: NAMES[n % 8] as AnsiColor, bright: n >= 8 };
  }
  return undefined;
}

export type ParsedLine = {
  spans: AnsiSpan[];
  /** The text without any sequence, as a person reads it; what search looks at. */
  plain: string;
  /** Characters left out because the line is over the bound (at least this many when the line was cut before it was scanned). */
  hidden: number;
};

export type ParseOptions = { maxChars?: number };

/** parseLogLine turns one raw log line into colored, neutralized, bounded spans. */
export function parseLogLine(raw: string, options: ParseOptions = {}): ParsedLine {
  const maxChars = options.maxChars ?? DEFAULT_MAX_LINE_CHARS;
  const scanLimit = Math.max(maxChars * 8, 16_384);
  const head = afterCarriageReturn(raw);
  const scanned = clip(head, scanLimit);
  const cleaned = stripControlSequences(scanned.text);
  const spans: AnsiSpan[] = [];
  let shown = 0;
  let plainLength = 0;
  type Entry = { content: string; fg: string | null; decorations: string[]; isInverted?: boolean };
  const entries: Entry[] = cleaned.includes(ESC)
    ? Anser.ansiToJson(cleaned, { json: true, remove_empty: true, use_classes: true })
    : [{ content: cleaned, fg: null, decorations: [], isInverted: false }];
  for (const e of entries) {
    plainLength += e.content.length;
    if (shown >= maxChars || e.content === '') continue;
    const room = clip(e.content, maxChars - shown);
    shown += room.text.length;
    const span: AnsiSpan = { text: neutralize(room.text) };
    if (e.isInverted) span.inverse = true;
    else {
      const fg = colorOf(e.fg);
      if (fg) {
        span.color = fg.color;
        if (fg.bright) span.bright = true;
      }
    }
    for (const d of e.decorations) {
      if (d === 'bold') span.bold = true;
      else if (d === 'dim') span.dim = true;
      else if (d === 'italic') span.italic = true;
      else if (d === 'underline') span.underline = true;
      else if (d === 'strikethrough') span.strike = true;
    }
    spans.push(span);
  }
  return { spans, plain: spans.map((s) => s.text).join(''), hidden: Math.max(0, plainLength - shown) + scanned.hidden };
}

/** plainLogText is the text of a raw line without sequences, for search; it is not neutralized or bounded. */
export function plainLogText(raw: string): string {
  const head = afterCarriageReturn(raw);
  if (!head.includes(ESC) && !head.includes('\b') && !head.includes('\u0007')) return head;
  const cleaned = stripControlSequences(head);
  return cleaned.includes(ESC) ? cleaned.replace(new RegExp(`${ESC}\\[[0-9;:]*m`, 'g'), '') : cleaned;
}

export type SearchOptions = { caseSensitive?: boolean };

/** matchRanges lists the [start, end) ranges where the query occurs in a text, without overlaps. An empty query matches nothing. */
export function matchRanges(text: string, query: string, options: SearchOptions = {}): [number, number][] {
  if (query === '') return [];
  const haystack = options.caseSensitive ? text : text.toLowerCase();
  const needle = options.caseSensitive ? query : query.toLowerCase();
  const out: [number, number][] = [];
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + needle.length)) out.push([at, at + needle.length]);
  if (out.length === 0 || haystack.length === text.length) return out;
  // The lower case of some letters is longer than the letter: go back to the places in the text.
  const place: number[] = [];
  for (let i = 0; i < text.length; i++) for (let n = (text[i] as string).toLowerCase().length; n > 0; n--) place.push(i);
  return out.map(([from, to]) => [place[from] as number, (place[to - 1] as number) + 1]);
}

/** searchLines is the index of every raw line whose plain text contains the query, in order. */
export function searchLines(lines: readonly string[], query: string, options: SearchOptions = {}): number[] {
  if (query === '') return [];
  const out: number[] = [];
  for (let i = 0; i < lines.length; i++) if (matchRanges(plainLogText(lines[i] as string), query, options).length > 0) out.push(i);
  return out;
}

/** highlightSpans splits spans at the matches of a query and marks the matching pieces. The text is unchanged. */
export function highlightSpans(spans: AnsiSpan[], query: string, options: SearchOptions = {}): AnsiSpan[] {
  const ranges = matchRanges(spans.map((s) => s.text).join(''), query, options);
  if (ranges.length === 0) return spans;
  const out: AnsiSpan[] = [];
  let offset = 0;
  let r = 0;
  for (const span of spans) {
    const end = offset + span.text.length;
    let at = offset;
    while (at < end) {
      while (r < ranges.length && (ranges[r] as [number, number])[1] <= at) r++;
      const range = ranges[r];
      if (!range || range[0] >= end) {
        out.push({ ...span, text: span.text.slice(at - offset) });
        at = end;
      } else if (range[0] > at) {
        out.push({ ...span, text: span.text.slice(at - offset, range[0] - offset) });
        at = range[0];
      } else {
        const stop = Math.min(range[1], end);
        out.push({ ...span, text: span.text.slice(at - offset, stop - offset), match: true });
        at = stop;
      }
    }
    offset = end;
  }
  return out;
}

/** The id of a log line, 1 based: L120. */
export const logAnchor = (line: number) => `L${line}`;

/** parseLogAnchor reads "#L120" or "#L120-L130" (with or without #) as an inclusive 1 based range. */
export function parseLogAnchor(value: string): { from: number; to: number } | undefined {
  const m = /^#?L(\d+)(?:-L?(\d+))?$/.exec(value);
  if (!m) return undefined;
  const from = Number(m[1]);
  const to = m[2] === undefined ? from : Number(m[2]);
  if (from < 1 || to < 1) return undefined;
  return { from: Math.min(from, to), to: Math.max(from, to) };
}

export type ScrollMetrics = { offset: number; viewport: number; content: number };

/** isAtEnd says whether a scroll position shows the end of the content, within a tolerance in pixels. */
export function isAtEnd(m: ScrollMetrics, tolerance = 2): boolean {
  return m.content - (m.offset + m.viewport) <= tolerance;
}

export type RowWindow = { start: number; end: number };

/**
 * rowWindow is the rows to render for a list of fixed height rows: the ones in view plus an overscan on each side.
 * start is inclusive and end exclusive. With no rows or no viewport it is empty.
 */
export function rowWindow(input: { count: number; rowHeight: number; offset: number; viewport: number; overscan?: number }): RowWindow {
  const { count, rowHeight, offset, viewport, overscan = 8 } = input;
  if (count <= 0 || rowHeight <= 0 || viewport <= 0) return { start: 0, end: 0 };
  const first = Math.floor(Math.max(0, offset) / rowHeight);
  const last = Math.ceil((Math.max(0, offset) + viewport) / rowHeight);
  return { start: Math.max(0, first - overscan), end: Math.min(count, last + overscan) };
}

export type LogLabels = {
  search: string;
  next: string;
  previous: string;
  /** "3 of 12" */
  matches: (index: number, total: number) => string;
  noMatches: string;
  pause: string;
  follow: string;
  following: string;
  paused: string;
  announce: string;
  announceOn: string;
  /** "Lines 1 to 40 of 100,000" */
  range: (from: number, to: number, total: number) => string;
  empty: string;
  charactersHidden: (count: number) => string;
  copyLink: string;
  caseSensitive: string;
  /** Read before a line that came from an error stream. */
  errorPrefix: string;
};

export const defaultLogLabels: LogLabels = {
  search: 'Search the log',
  next: 'Next match',
  previous: 'Previous match',
  matches: (index, total) => `${index} of ${total}`,
  noMatches: 'No matches',
  pause: 'Pause',
  follow: 'Follow',
  following: 'Following the end of the log',
  paused: 'Paused',
  announce: 'Announce new lines',
  announceOn: 'Announcing new lines',
  range: (from, to, total) => `Lines ${from} to ${to} of ${total}`,
  empty: 'No log lines yet',
  charactersHidden: (count) => `${count} more characters not shown`,
  copyLink: 'Link to this line',
  caseSensitive: 'Match case',
  errorPrefix: 'error: ',
};
