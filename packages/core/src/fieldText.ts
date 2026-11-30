// Text commit normalizers for TextField `normalize`. They run at the commit boundary (blur, Enter), never on every
// keystroke, so an IME composition or an edit in progress is never rewritten. Headless: no platform import.

export type TextCommit = { readonly kind: 'ok'; readonly value: string } | { readonly kind: 'error'; readonly code: string; readonly message: string };

/** singleLine turns pasted line breaks and tabs into spaces, collapses repeated spaces and trims the edges. */
export function singleLine(raw: string): TextCommit {
  return {
    kind: 'ok',
    value: raw
      .replace(/[\r\n\t\u2028\u2029]+/g, ' ')
      .replace(/ {2,}/g, ' ')
      .trim(),
  };
}

/** multiLine keeps the line structure, normalizes line endings to \n and removes trailing whitespace of the value. */
export function multiLine(raw: string): TextCommit {
  return { kind: 'ok', value: raw.replace(/\r\n?/g, '\n').replace(/\s+$/u, '') };
}

type Segmenter = new (locale?: string, options?: { granularity: 'grapheme' }) => { segment(text: string): Iterable<unknown> };

/** graphemeLength counts user-perceived characters, so a limit never splits a combining mark or an emoji. */
export function graphemeLength(text: string): number {
  const segmenter = (Intl as unknown as { Segmenter?: Segmenter }).Segmenter;
  if (!segmenter) return Array.from(text).length;
  let count = 0;
  for (const _ of new segmenter(undefined, { granularity: 'grapheme' }).segment(text)) count++;
  return count;
}

/** asciiDigits turns Arabic-Indic and Eastern Arabic-Indic digits and the Arabic decimal and group marks into ASCII. */
export function asciiDigits(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/\u066b/g, '.')
    .replace(/\u066c/g, ',');
}

/**
 * pastedLine turns pasted line breaks into spaces as they arrive, so a single-line field never holds a value its contract
 * rejects. Unlike singleLine it keeps every other character, so it is safe while the person types.
 */
export const pastedLine = (text: string): string => text.replace(/[\r\n\u2028\u2029]+/g, ' ');
