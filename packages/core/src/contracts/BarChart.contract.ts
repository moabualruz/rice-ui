import type { Band, ChartLabels, ChartSeriesInput } from '../charts.js';

// The BarChart contract: the one props type the web (packages/web/src/charts/BarChart.tsx) and native
// (packages/native/src/charts/SeriesCharts.tsx) renderers both take (docs/STANDARD.md). The English words are
// defaultChartLabels in @moabualruz/rice-ui-core/charts.

export type BarChartProps = {
  /** The x steps; every series has one value per label. */
  labels: readonly string[];
  series: readonly ChartSeriesInput[];
  yTitle: string;
  xTitle: string;
  /** Names the chart (the figure on web, the image element on native). */
  label: string;
  /**
   * `group` draws the series side by side, `stack` on top of each other, `diverge` the first series above zero and the
   * second below it (a third series and later are drawn below zero too, side by side); the axis reads both sides as positive amounts.
   * Default `group`.
   */
  mode?: 'group' | 'stack' | 'diverge';
  /** The takeaway in words; defaults to a generated description of every series. */
  summary?: string;
  unit?: string;
  format?: (n: number) => string;
  /** Threshold bands behind the plot, from the product. Named in the legend in every mode; not drawn in `diverge`. */
  bands?: readonly Band[];
  words?: Partial<ChartLabels>;
  /** Native only: the drawing width in points. Ignored on web, which sizes by its container. */
  width?: number;
  /** Native only: the drawing height in points. Ignored on web, which sizes by its container. */
  height?: number;
};
