import type { ReactNode } from 'react';

import type { DiffFile, DiffHunk, DiffInput, DiffLabels } from '../diff.js';

// The Diff contract: the one props type the web (packages/web/src/viewers/Diff.tsx) and native
// (packages/native/src/viewers/Diff.tsx) renderers both take (docs/STANDARD.md). The native Diff is the read-only unified
// fallback: no split layout, no syntax coloring and no toolbar, so those props are web only. The shared English words are
// defaultDiffLabels in @moabualruz/rice-ui-core/viewers.

/** The kinds of token a highlighter reports. Colors come from the syntax-* theme roles on web; anything else is plain text. */
export type SyntaxKind = 'keyword' | 'string' | 'number' | 'name' | 'comment';
export type HighlightToken = { text: string; kind?: SyntaxKind };

/**
 * A highlighter turns the lines of one side of a hunk into tokens, one array per line. It may be async (shiki loads
 * grammars lazily); return undefined for a language it does not know and the lines stay plain.
 */
export type Highlighter = (lines: string[], language: string) => HighlightToken[][] | undefined | Promise<HighlightToken[][] | undefined>;

export type DiffHunkContext = { file: DiffFile; hunk: DiffHunk };

export type DiffProps = DiffInput & {
  /** The accessible name of the diff ("Changes to config.yaml"). */
  label: string;
  /** Web only: the controlled layout. Ignored on native, which is always unified. */
  mode?: 'unified' | 'split';
  /** Web only. Ignored on native. */
  defaultMode?: 'unified' | 'split';
  /** Web only. Ignored on native. */
  onModeChange?: (mode: 'unified' | 'split') => void;
  /** Web only: the language of the code ("typescript"); with `highlight` it colors tokens. Ignored on native. */
  language?: string;
  /** Web only. Ignored on native. */
  highlight?: Highlighter;
  /** The anchor id of the selected line (see lineAnchor in core): it is marked, and scrolled to when it changes. */
  anchor?: string;
  /** Called with a line's anchor when a person selects it (a click or press on the line, or Enter on the row on web). */
  onAnchor?: (anchor: string) => void;
  /** A slot in each hunk header, for the product's own buttons. */
  renderHunkControls?: (context: DiffHunkContext) => ReactNode;
  /** The most characters one line shows; the rest is counted. Default 2000 on web, 500 on native. */
  maxLineChars?: number;
  /** The most lines drawn before "Show more", at least 1. Default 10000 on web, 5000 on native. */
  maxLines?: number;
  /** Web only: the level of the file and change headings. Default 3. Ignored on native. */
  headingLevel?: 2 | 3 | 4 | 5;
  /** Web only. Ignored on native, which has no toolbar. */
  hideToolbar?: boolean;
  labels?: Partial<DiffLabels & { showMore: (count: number) => string; invalid: (code: string, message: string) => string }>;
};
