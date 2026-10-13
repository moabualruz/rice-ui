import { type ChartLabels, type ChartValue, defaultChartLabels, histogram } from '@moabualruz/rice-ui-core/charts';

import { SeriesBarChart } from './SeriesCharts.tsx';

// The native histogram: the headless binning of @moabualruz/rice-ui-core/charts drawn as bars, with the count of values outside
// a given range and of unknown readings in the summary, so it never hides what it left out. Same props as the web Histogram.
export type HistogramProps = {
  values: ChartValue[];
  label: string;
  xTitle?: string;
  yTitle?: string;
  bins?: number;
  min?: number;
  max?: number;
  unit?: string;
  format?: (n: number) => string;
  summary?: string;
  width?: number;
  height?: number;
  words?: Partial<ChartLabels> & { outside?: (count: number) => string; unknownValues?: (count: number) => string; count?: string };
};

export function Histogram({
  values,
  label,
  xTitle = '',
  yTitle = 'Count',
  bins,
  min,
  max,
  unit = '',
  format = (n) => String(Math.round(n * 100) / 100),
  summary,
  width,
  height,
  words,
}: HistogramProps) {
  const l = { ...defaultChartLabels, outside: (c: number) => `${c} outside the range.`, unknownValues: (c: number) => `${c} unknown.`, count: 'Count', ...words };
  const h = histogram(values, { bins, min, max });
  const labels = h.bins.map((b) => l.histogramBin(`${format(b.from)}${unit}`, `${format(b.to)}${unit}`));
  const counts = h.bins.map((b) => b.count);
  const total = counts.reduce((a, b) => a + b, 0);
  const peakAt = counts.indexOf(Math.max(0, ...counts));
  const base =
    summary ??
    (h.bins.length === 0
      ? `${label}: ${l.noData}`
      : `${label}: ${total} ${total === 1 ? 'value' : 'values'} in ${h.bins.length} bins. The most values, ${counts[peakAt]}, are in ${labels[peakAt]}.`);
  const extra = [h.outside > 0 ? l.outside(h.outside) : '', h.unknown > 0 ? l.unknownValues(h.unknown) : ''].filter(Boolean).join(' ');
  return (
    <SeriesBarChart
      label={label}
      labels={labels}
      series={[{ name: l.count, values: counts }]}
      xTitle={xTitle}
      yTitle={yTitle}
      summary={extra ? `${base} ${extra}` : base}
      width={width}
      height={height}
      words={words}
    />
  );
}
