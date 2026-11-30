// Headless helpers behind the contributed web widgets (CopyButton, Avatar, TagField, CodeEditor), shared with a later
// native renderer. They take their platform services as arguments, so this module touches no DOM.

/** The part of the Clipboard API a copy needs; the web passes navigator.clipboard, native passes its own. */
export type ClipboardWriter = { writeText: (text: string) => Promise<void> };
export type CopyResult = 'copied' | 'failed' | 'unavailable';

/** copyText writes text with the given clipboard and says how it went; it never throws. */
export async function copyText(text: string, clipboard: ClipboardWriter | undefined | null): Promise<CopyResult> {
  if (!clipboard || typeof clipboard.writeText !== 'function') return 'unavailable';
  try {
    await clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/** initials takes the first letter of up to `max` words of a name, upper-cased by locale; an empty name gives ''. */
export function initials(name: string, max = 2): string {
  const words = name
    .trim()
    .split(/[\s._@-]+/u)
    .filter(Boolean);
  return words
    .slice(0, max)
    .map((word) => [...word][0] ?? '')
    .join('')
    .toLocaleUpperCase();
}

export type TagOptions = {
  /** Most tags kept. Defaults to no limit. */
  max?: number;
  /** Longest tag in characters. Defaults to 64. */
  maxLength?: number;
  /** Characters that end a tag while typing or pasting. Defaults to comma and newline. */
  separators?: string[];
  /** True keeps tags that differ only in case. Defaults to false. */
  caseSensitive?: boolean;
};
export type TagRejection = { value: string; reason: 'duplicate' | 'too-long' | 'limit' };
export type TagResult = { tags: string[]; rejected: TagRejection[] };

/** addTags splits typed or pasted text into trimmed tags and appends the new ones, reporting each refused value. */
export function addTags(existing: readonly string[], input: string, options: TagOptions = {}): TagResult {
  const { max = Number.POSITIVE_INFINITY, maxLength = 64, separators = [',', '\n'], caseSensitive = false } = options;
  const key = (value: string) => (caseSensitive ? value : value.toLocaleLowerCase());
  const seen = new Set(existing.map(key));
  const tags = [...existing];
  const rejected: TagRejection[] = [];
  let parts = [input];
  for (const separator of separators) parts = parts.flatMap((part) => part.split(separator));
  for (const value of parts.map((part) => part.trim()).filter(Boolean)) {
    if (seen.has(key(value))) rejected.push({ value, reason: 'duplicate' });
    else if ([...value].length > maxLength) rejected.push({ value, reason: 'too-long' });
    else if (tags.length >= max) rejected.push({ value, reason: 'limit' });
    else {
      seen.add(key(value));
      tags.push(value);
    }
  }
  return { tags, rejected };
}

export type JsonCheck = { ok: true; value: unknown } | { ok: false; message: string; line: number; column: number };

// Engines report a parse error position in different words; this reads the offset or the line and column forms.
function errorPosition(text: string, message: string): { line: number; column: number } {
  const lineColumn = /line (\d+) column (\d+)/i.exec(message);
  if (lineColumn) return { line: Number(lineColumn[1]), column: Number(lineColumn[2]) };
  const offset = /position (\d+)/i.exec(message);
  if (!offset) return { line: 1, column: 1 };
  const before = text.slice(0, Number(offset[1])).split('\n');
  return { line: before.length, column: (before.at(-1)?.length ?? 0) + 1 };
}

/** checkJson parses text as JSON and returns the value, or the engine's message with a 1-based line and column. */
export function checkJson(text: string): JsonCheck {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, message, ...errorPosition(text, message) };
  }
}

/**
 * formatJson pretty-prints valid JSON with the given indent (0 for compact) and returns null for invalid text. It re-indents
 * the token stream instead of parsing to values, so every number literal (9007199254740993, 1e400, -0.10) and every
 * string (escapes included) stays exactly as written.
 */
export function formatJson(text: string, indent: number | string = 2): string | null {
  if (!checkJson(text).ok) return null;
  // The indent follows JSON.stringify: a number is truncated and clamped to 0..10 spaces (NaN is 0), a string is cut to
  // its first 10 characters.
  const unit = typeof indent === 'string' ? indent.slice(0, 10) : ' '.repeat(Math.min(10, Math.max(0, Math.trunc(indent) || 0)));
  const line = (depth: number) => (unit ? `\n${unit.repeat(depth)}` : '');
  let out = '';
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j;
    } else if (c === '{' || c === '[') {
      const close = c === '{' ? '}' : ']';
      let k = i + 1;
      while (/\s/.test(text[k])) k++;
      if (text[k] === close) {
        out += c + close;
        i = k;
      } else {
        depth++;
        out += c + line(depth);
      }
    } else if (c === '}' || c === ']') {
      depth--;
      out += line(depth) + c;
    } else if (c === ',') out += c + line(depth);
    else if (c === ':') out += unit ? ': ' : ':';
    else if (!/\s/.test(c)) out += c;
  }
  return out;
}

/** Protocols a rendered link or image may carry; anything else (javascript:, data:, vbscript:, file:) is dropped. */
export const SAFE_URL_PROTOCOLS = ['http:', 'https:', 'mailto:'] as const;

/**
 * safeUrl returns the URL when it is relative (path, query or fragment) or uses an allowed protocol, and null
 * otherwise, so content from users or upstreams cannot place a script URL in a link or an image.
 */
export function safeUrl(url: string | null | undefined, protocols: readonly string[] = SAFE_URL_PROTOCOLS): string | null {
  const value = (url ?? '').trim();
  if (!value) return null;
  // Control characters and spaces inside a scheme are how script URLs get past naive checks; refuse them outright.
  if ([...value].some((ch) => (ch.codePointAt(0) ?? 0) < 32 || ch.codePointAt(0) === 127)) return null;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(value);
  if (!scheme) return value.startsWith('//') ? null : value;
  return protocols.includes(`${scheme[1].toLowerCase()}:`) ? value : null;
}
