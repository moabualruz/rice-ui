// Text that comes from outside (a patch, a build log, a timeline title) is shown as text and nothing else (ticket
// rice-ui-v1/21). Nothing here builds markup: the web and native viewers only ever put these strings into text nodes.
// This module removes what a text node can still do to a reader: bidirectional controls that reorder what is
// displayed (the "Trojan Source" class), zero width characters that hide a difference, control characters and lone
// surrogates. Each one is replaced by a visible <U+XXXX> marker, so the difference between two lines is never hidden.
//
// Error codes are lowercase kebab-case (T14): invalid-patch, input-too-large.

export type ViewerErrorCode = 'invalid-patch' | 'input-too-large';

/** The only error the viewer models throw: the input cannot be shown (not a patch, or larger than the stated bound). */
export class ViewerError extends Error {
  readonly code: ViewerErrorCode;
  constructor(code: ViewerErrorCode, message: string) {
    super(message);
    this.name = 'ViewerError';
    this.code = code;
  }
}

// C0 controls except tab, DEL and the C1 block; bidi controls (LRM, RLM, ALM, LRE..RLO, LRI..PDI); zero width space,
// ZWNJ, ZWJ, word joiner and the byte order mark; lone surrogates.
const HIDDEN =
  // biome-ignore lint/suspicious/noControlCharactersInRegex: matching control characters is the purpose
  /[\u0000-\u0008\u000a-\u001f\u007f-\u009f\u061c\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

const marker = (code: number) => `<U+${code.toString(16).toUpperCase().padStart(4, '0')}>`;

/** neutralize makes every character that could reorder, hide or break the line visible as a <U+XXXX> marker. */
export function neutralize(text: string): string {
  return text.replace(HIDDEN, (c) => marker(c.charCodeAt(0)));
}

/** hasHidden is true when neutralize would change the text. */
export function hasHidden(text: string): boolean {
  HIDDEN.lastIndex = 0;
  const found = HIDDEN.test(text);
  HIDDEN.lastIndex = 0;
  return found;
}

export type Clipped = { text: string; hidden: number };

/** clip keeps at most max UTF-16 units without cutting a surrogate pair; hidden is the number of units left out. */
export function clip(text: string, max: number): Clipped {
  if (text.length <= max) return { text, hidden: 0 };
  let end = Math.max(0, Math.floor(max));
  const last = text.charCodeAt(end - 1);
  if (end > 0 && last >= 0xd800 && last <= 0xdbff) end -= 1;
  return { text: text.slice(0, end), hidden: text.length - end };
}

/** safeLine is clip, then neutralize: the string a viewer may put in a text node, and how much of the line it left out. */
export function safeLine(text: string, maxChars: number): Clipped {
  const c = clip(text, maxChars);
  return { text: neutralize(c.text), hidden: c.hidden };
}

export type Decoded = { text: string; replaced: number };

/** decodeUtf8 reads bytes as UTF-8; every malformed sequence becomes U+FFFD (never an exception), and replaced counts them. */
export function decodeUtf8(bytes: Uint8Array): Decoded {
  const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  let replaced = 0;
  for (let i = text.indexOf('�'); i !== -1; i = text.indexOf('�', i + 1)) replaced++;
  return { text, replaced };
}

/** The default bound on the characters of one rendered line. A line longer than this shows its start and the count left out. */
export const DEFAULT_MAX_LINE_CHARS = 2000;
