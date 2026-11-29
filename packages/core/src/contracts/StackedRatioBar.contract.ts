// The StackedRatioBar contract: the one props type the web (packages/web/src/charts/StackedRatioBar.tsx) and native
// (packages/native/src/charts/StackedRatioBar.tsx) renderers both take (docs/STANDARD.md).

export type RatioSegment = { id: string; label: string; count: number; color?: string };

export type StackedRatioBarLabels = { unknown?: string; of?: (total: number) => string; percent?: (value: number) => string };

export type StackedRatioBarProps = {
  /** Names the whole ("Checks of the last run"). */
  label: string;
  segments: readonly RatioSegment[];
  /** Items whose state could not be observed; they are inside the total. */
  unknown?: number;
  /** The denominator when it is larger than the segments and the unknown together (items not yet reported). */
  total?: number;
  words?: StackedRatioBarLabels;
  /** Native only: the bar width in points, default 320. Web sizes by its container. */
  width?: number;
};
