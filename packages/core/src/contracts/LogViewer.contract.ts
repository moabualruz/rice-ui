import type { LogLabels } from '../logs.js';

// The LogViewer contract: the one props type the web (packages/web/src/viewers/LogViewer.tsx) and native
// (packages/native/src/viewers/LogViewer.tsx) renderers both take (docs/STANDARD.md). The shared English words are
// defaultLogLabels in @moabualruz/rice-ui-core/viewers.

/** The words of the log: the shared LogLabels plus two the native list speaks. */
export type LogViewerLabels = LogLabels & {
  /** Native only: the announcement of lines appended while announcing is on. Ignored on web. */
  newLines: (count: number) => string;
  /** Native only: the accessible text of one row. Ignored on web. */
  line: (number: number, text: string) => string;
};

export type LogViewerProps = {
  /** The accessible name of the log ("Build log, job 4471"). */
  label: string;
  /** The raw lines, with any terminal sequences. Pass a new array when lines are appended. */
  lines: readonly string[];
  /** The height of the viewer in pixels (default 360 on web, 320 on native). A CSS length string is web only; native then keeps its default. */
  height?: number | string;
  follow?: boolean;
  defaultFollow?: boolean;
  onFollowChange?: (following: boolean) => void;
  announce?: boolean;
  defaultAnnounce?: boolean;
  onAnnounceChange?: (announce: boolean) => void;
  defaultQuery?: string;
  /** The selected line or range: "L120" or "L5-L9". It is marked, and scrolled to when it changes. */
  anchor?: string;
  /** Called with "L120" when a person picks a line number or uses the "Link to line" button. */
  onAnchor?: (anchor: string) => void;
  /** Lines that came from an error stream (stderr): drawn in the error role and read with an "error:" prefix. */
  isError?: (index: number) => boolean;
  maxLineChars?: number;
  labels?: Partial<LogViewerLabels>;
};
