import { type LineChartProps, lineChartSeriesProps } from '@moabualruz/rice-ui-core/contracts';

import { SeriesLineChart } from './charts/SeriesCharts.tsx';

// LineChart takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md): the framed chart with its
// summary, table toggle, legend, bands, several series and unknown readings, the same props as the web LineChart. The
// deprecated single-series input (`values` and `accessibilityLabel`) is normalized to that shape here and drawn bare: the image
// element named by the takeaway alone, with no table toggle or legend, so it stays one screen reader stop.
export type { LineChartProps } from '@moabualruz/rice-ui-core/contracts';

export function LineChart(props: LineChartProps) {
  const normalized = lineChartSeriesProps(props);
  if (props.series !== undefined) return <SeriesLineChart {...normalized} />;
  // The deprecated input keeps its one screen reader stop and its drawing: the image element alone (no table toggle or legend),
  // 160 points high and with no y title, as before the shared contract.
  return <SeriesLineChart {...normalized} yTitle="" height={props.height ?? 160} bare />;
}
