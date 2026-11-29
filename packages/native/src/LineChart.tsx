import { type LineChartProps, lineChartSeriesProps } from '@moabualruz/rice-ui-core/contracts';

import { SeriesLineChart } from './charts/SeriesCharts.tsx';

// LineChart takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md): the framed chart with its
// summary, table toggle, legend, bands, several series and unknown readings, the same props as the web LineChart. The
// deprecated single-series input (`values` and `accessibilityLabel`) is normalized to that shape here, so it draws as the
// framed chart with one series and an image element named by the takeaway alone.
export type { LineChartProps } from '@moabualruz/rice-ui-core/contracts';

export function LineChart(props: LineChartProps) {
  return <SeriesLineChart {...lineChartSeriesProps(props)} />;
}
