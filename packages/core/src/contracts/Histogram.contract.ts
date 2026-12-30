import type { ChartLabels, ChartValue } from '../charts.js';

// The Histogram contract: the one props type the web (packages/web/src/charts/Histogram.tsx) and native
// (packages/native/src/charts/Histogram.tsx) renderers both take (docs/STANDARD.md). The binning is histogram in
// @moabualruz/rice-ui-core/charts; the chart words are defaultChartLabels there.

export type HistogramLabels = Partial<ChartLabels> & {
  /** The summary sentence for values outside a given range ("2 outside the range."). */
  outside?: (count: number) => string;
  /** The summary sentence for unknown readings ("1 unknown."). */
  unknownValues?: (count: number) => string;
  /** The name of the count series and the default y axis title ("Count"). */
  count?: string;
};

export type HistogramProps = {
  values: readonly ChartValue[];
  /** Names the chart. */
  label: string;
  /** The measured quantity ("Build time"); the x axis title and the first table column. */
  xTitle: string;
  /** Default "Count". */
  yTitle?: string;
  /** The bin count defaults to Sturges' rule. Equal edges widen when both are inferred; otherwise they give one bin. */
  bins?: number;
  /** The lower edge; values below it are counted as outside, never dropped. */
  min?: number;
  /** The upper edge; values above it are counted as outside, never dropped. */
  max?: number;
  unit?: string;
  format?: (n: number) => string;
  summary?: string;
  words?: HistogramLabels;
  /** Native only: the drawing width in points. Ignored on web, which sizes by its container. */
  width?: number;
  /** Native only: the drawing height in points. Ignored on web, which sizes by its container. */
  height?: number;
};
