import { Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { useTheme } from '../theme.tsx';
import { fillOf, Patterns, patternOf, useChartId, useSeriesColors } from './parts.tsx';

// The native stacked ratio bar (carrier for CB-22 and CB-17): the parts of one whole as bar segments, each a count with its label
// and percent and a pattern fill as well as a color; an unknown count is its own hatched segment inside the denominator. The bar
// is decorative; the one image element is named by the label and every part with its count, percent and the whole.
export type RatioSegment = { id: string; label: string; count: number; color?: string };

export type StackedRatioBarProps = {
  label: string;
  segments: RatioSegment[];
  unknown?: number;
  total?: number;
  width?: number;
  words?: { unknown?: string; of?: (total: number) => string; percent?: (value: number) => string };
};

const pct = (v: number) => (v > 0 && v < 1 ? '<1%' : v < 100 && v > 99 ? '>99%' : `${Math.round(v)}%`);

export function StackedRatioBar({ label, segments, unknown = 0, total, width = 320, words }: StackedRatioBarProps) {
  const t = useTheme();
  const id = useChartId();
  const colorOf = useSeriesColors();
  const l = { unknown: 'Unknown', of: (n: number) => `of ${n}`, percent: pct, ...words };
  const counted = segments.reduce((a, q) => a + Math.max(0, q.count), 0) + Math.max(0, unknown);
  const whole = Math.max(total ?? counted, counted);
  const parts = [
    ...segments.map((q, i) => ({ key: q.id, label: q.label, count: q.count, color: colorOf(q, i), index: i })),
    ...(unknown > 0 ? [{ key: '__unknown', label: l.unknown, count: unknown, color: t.unknownFg, index: segments.length }] : []),
  ];
  const share = (count: number) => (whole === 0 ? 0 : (count / whole) * 100);
  const text = `${label}: ${parts.map((q) => `${q.count} ${q.label} (${l.percent(share(q.count))})`).join(', ')} ${l.of(whole)}`;
  let x = 0;
  return (
    <View role="img" accessible accessibilityLabel={text} testID="stacked-ratio-bar" style={{ gap: t.sp4 }}>
      <Svg width={width} height={14} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Patterns id={id} colors={parts.map((q) => q.color)} />
        {parts.map((q) => {
          const w = (share(q.count) / 100) * width;
          const rect = <Rect key={q.key} x={x} y={0} width={w} height={14} fill={fillOf(id, q.index, q.color)} stroke={patternOf(q.index) === 'solid' ? undefined : q.color} />;
          x += w;
          return rect;
        })}
      </Svg>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: t.sp2 }}>
        {parts.map((q) => (
          <Text key={q.key} style={{ color: t.fg2, fontSize: t.fs1 }}>{`${q.label} ${q.count} (${l.percent(share(q.count))})`}</Text>
        ))}
        <Text style={{ color: t.fg3, fontSize: t.fs1 }}>{l.of(whole)}</Text>
      </View>
    </View>
  );
}
