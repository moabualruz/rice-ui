import { type Band, type ChartLabels, type ChartSeriesInput, defaultChartLabels } from '../charts.js';

// The LineChart contract: the one props type the web (packages/web/src/charts/LineChart.tsx) and native
// (packages/native/src/LineChart.tsx) renderers both take (docs/STANDARD.md). The English words are defaultChartLabels in
// @moabualruz/rice-ui-core/charts. Both renderers pass their props through lineChartSeriesProps first, so the deprecated
// single-series input draws as the shared multi-series chart.

/** The shared multi-series chart. */
export type LineChartSeriesProps = {
  /** The x steps; every series has one value per label. */
  labels: readonly string[];
  series: readonly ChartSeriesInput[];
  yTitle: string;
  xTitle: string;
  /** Names the chart (the figure on web, the image element on native). */
  label: string;
  /** The takeaway in words; defaults to a generated description of every series. An empty string draws no summary. */
  summary?: string;
  unit?: string;
  format?: (n: number) => string;
  /** Threshold bands behind the plot, from the product (the levels and their words are never rice-ui constants). */
  bands?: readonly Band[];
  /** Draw at most this many points per series (LTTB); the table and the summary keep every point. Default 500 on web, 300 on native. */
  maxPoints?: number;
  words?: Partial<ChartLabels>;
  /** Native only: the drawing width in points. Ignored on web, which sizes by its container. */
  width?: number;
  /** Native only: the drawing height in points. Ignored on web, which sizes by its container. */
  height?: number;
  values?: never;
  accessibilityLabel?: never;
};

/**
 * @deprecated The single-series input of the first native LineChart: pass `label`, `labels` and one `series` instead. Both
 * renderers draw it as the shared chart with one series named "Value" (`value`) over "Step" (`step`), the label as its name and no
 * summary, so the image element is still named by the takeaway alone. The native renderer draws it bare (the image element with no
 * table toggle or legend), so it stays one screen reader stop.
 */
export type LineChartValuesProps = {
  /** Names the chart and states its takeaway for screen readers. */
  accessibilityLabel: string;
  /** @deprecated Pass `series={[{ name, values }]}` with `label`, `labels`, `yTitle` and `xTitle`. */
  values: readonly number[];
  /** The x step names by position; a missing one is its 1-based position. */
  labels?: readonly string[];
  /** Native only, as on the series input. */
  width?: number;
  /** Native only, as on the series input. */
  height?: number;
  /** The chart words, as on the series input; `value` and `step` name the one series and the x title (docs/i18n.md). */
  words?: Partial<ChartLabels>;
  series?: never;
};

export type LineChartProps = LineChartSeriesProps | LineChartValuesProps;

/** lineChartSeriesProps normalizes either input to the shared multi-series shape at the renderer boundary. */
export function lineChartSeriesProps(props: LineChartProps): LineChartSeriesProps {
  if (props.series !== undefined) return props;
  const { accessibilityLabel, values, labels, width, height, words } = props;
  const value = words?.value ?? defaultChartLabels.value;
  return {
    label: accessibilityLabel,
    labels: values.map((_, i) => labels?.[i] ?? String(i + 1)),
    series: [{ name: value, values }],
    yTitle: value,
    xTitle: words?.step ?? defaultChartLabels.step,
    words,
    summary: '',
    width,
    height,
  };
}
