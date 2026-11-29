import { defaultChartLabels, histogram } from '@moabualruz/rice-ui-core/charts';
import type { HistogramProps } from '@moabualruz/rice-ui-core/contracts';

import { BarChart } from './BarChart';

// Histogram bins values and draws the counts as bars (BarChart underneath: pattern fill, step by step reading, table toggle).
// The binning is the headless histogram of @moabualruz/rice-ui-core/charts: Sturges' rule unless the product sets the bin
// count, edges at the data range unless it sets them, values outside a given range counted and reported, never dropped,
// and unknown readings (null) counted apart. Both counts are in the summary, so a histogram never hides what it left out.

// Histogram takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md). The native only width and
// height are ignored: the chart sizes by its container.
export type { HistogramProps } from '@moabualruz/rice-ui-core/contracts';

export function Histogram({
  values,
  label,
  xTitle,
  yTitle = 'Count',
  bins,
  min,
  max,
  unit = '',
  format = (n) => String(Math.round(n * 100) / 100),
  summary,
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
    <BarChart
      label={label}
      labels={labels}
      series={[{ name: l.count, values: counts }]}
      yTitle={yTitle}
      xTitle={xTitle}
      summary={extra ? `${base} ${extra}` : base}
      words={words}
    />
  );
}
