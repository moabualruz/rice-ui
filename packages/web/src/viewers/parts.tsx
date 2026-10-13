import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

// Pieces the three viewers share (ticket rice-ui-v1/21). Text from outside reaches the page only as a React text child
// here: nothing in this folder builds markup from it, and `check:conventions` forbids dangerouslySetInnerHTML.

export const v = stylex.create({
  mono: { fontFamily: t.fontMono, fontSize: t.fs1, lineHeight: 1.5, tabSize: 4 },
  srOnly: { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' },
  focus: {
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '-2px',
    outlineColor: t.focus,
  },
  keyword: { color: t.syntaxKeyword },
  string: { color: t.syntaxString },
  number: { color: t.syntaxNumber },
  name: { color: t.syntaxName },
  comment: { color: t.syntaxComment, fontStyle: 'italic' },
});

/** The kinds of token a highlighter reports. Colors come from the syntax-* theme roles; anything else is plain text. */
export type SyntaxKind = 'keyword' | 'string' | 'number' | 'name' | 'comment';
export type HighlightToken = { text: string; kind?: SyntaxKind };

/**
 * A highlighter turns the lines of one side of a hunk into tokens, one array per line. It may be async (shiki loads
 * grammars lazily); return undefined for a language it does not know and the lines stay plain.
 */
export type Highlighter = (lines: string[], language: string) => HighlightToken[][] | undefined | Promise<HighlightToken[][] | undefined>;

export function Tokens({ tokens, text }: { tokens?: HighlightToken[]; text: string }): ReactNode {
  if (!tokens) return text;
  return tokens.map((token, i) =>
    token.kind ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: tokens are positional and never reordered
      <span key={i} {...stylex.props(v[token.kind])}>
        {token.text}
      </span>
    ) : (
      // biome-ignore lint/suspicious/noArrayIndexKey: tokens are positional and never reordered
      <span key={i}>{token.text}</span>
    ),
  );
}

/** navItems lists the elements marked data-nav inside a container, in document order. */
export function navItems(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('[data-nav]'));
}

/** focusItem makes one element the roving tab stop and focuses it, scrolling it into view. */
export function focusItem(container: HTMLElement, target: HTMLElement | undefined) {
  if (!target) return;
  for (const item of container.querySelectorAll<HTMLElement>('[data-nav][tabindex="0"]')) item.tabIndex = -1;
  target.tabIndex = 0;
  target.focus();
  target.scrollIntoView?.({ block: 'nearest' });
}
