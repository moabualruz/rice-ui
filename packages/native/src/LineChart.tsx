import { View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { SeriesLineChart, type SeriesLineChartProps } from './charts/SeriesCharts.tsx';
import { useTheme } from './theme.tsx';

export type LegacyLineChartProps = {
  /** Names the chart and states its takeaway for screen readers; the drawing itself is not read. */
  accessibilityLabel: string;
  values: number[];
  labels?: string[];
  width?: number;
  height?: number;
};

// LineChart is a small react-native-svg line chart on the shared tokens. The svg is hidden from the
// accessibility tree and the wrapper carries role "img" with the label, which is the pattern screen
// readers handle best for data graphics.
function LegacyLineChart({ accessibilityLabel, values, labels, width = 320, height = 160 }: LegacyLineChartProps) {
  const t = useTheme();
  const pad = { l: 28, r: 12, t: 12, b: 24 };
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const x = (i: number) => pad.l + (values.length > 1 ? (i * (width - pad.l - pad.r)) / (values.length - 1) : 0);
  const y = (v: number) => pad.t + (1 - (v - min) / span) * (height - pad.t - pad.b);
  const points = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  return (
    <View role="img" accessibilityLabel={accessibilityLabel} accessible style={{ width, height }}>
      <Svg width={width} height={height} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Line x1={pad.l} x2={width - pad.r} y1={height - pad.b} y2={height - pad.b} stroke={t.borderStrong} strokeWidth={1} />
        <Line x1={pad.l} x2={pad.l} y1={pad.t} y2={height - pad.b} stroke={t.border} strokeWidth={1} />
        <SvgText x={pad.l - 4} y={pad.t + 8} fill={t.fg3} fontSize={t.fs0} textAnchor="end">
          {String(max)}
        </SvgText>
        <SvgText x={pad.l - 4} y={height - pad.b} fill={t.fg3} fontSize={t.fs0} textAnchor="end">
          {String(min)}
        </SvgText>
        <Polyline points={points} fill="none" stroke={t.accent} strokeWidth={2.5} strokeLinejoin="round" />
        {values.map((v, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: data points are positional
          <Circle key={i} cx={x(i)} cy={y(v)} r={3.5} fill={t.accent} />
        ))}
        {labels?.map((l, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: labels are positional
          <SvgText key={i} x={x(i)} y={height - 6} fill={t.fg3} fontSize={t.fs0} textAnchor="middle">
            {l}
          </SvgText>
        ))}
      </Svg>
    </View>
  );
}

export type LineChartProps = LegacyLineChartProps | ({ series: SeriesLineChartProps['series'] } & SeriesLineChartProps);

// LineChart: with `series` it is the framed chart (summary, table toggle, legend, bands, several series, unknown readings, the same props as the
// web LineChart). With `values` and an `accessibilityLabel` it is the bare single series chart of ticket 11, one image element
// whose label is the takeaway; the screen reader runs of ticket 01 rest on that form.
export function LineChart(props: LineChartProps) {
  return 'series' in props ? <SeriesLineChart {...props} /> : <LegacyLineChart {...props} />;
}
