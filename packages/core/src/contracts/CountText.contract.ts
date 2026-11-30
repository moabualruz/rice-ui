import type { Count, CountLabels } from '../dataView.js';

// The CountText contract: the one props type the web (packages/web/src/data/states.tsx) and native
// (packages/native/src/data/states.tsx) renderers both take (docs/STANDARD.md).

export type CountTextProps = {
  count: Count;
  labels?: Partial<CountLabels>;
  /** Appended after an observed number ("12 files"); not shown with the unknown word. */
  unit?: string;
};
