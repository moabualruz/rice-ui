import { formatRatio, type Ratio, type RatioLabels, type StatusTone } from '@moabualruz/rice-ui-core/status';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, Line, Pattern, Rect } from 'react-native-svg';

import { useTheme } from '../theme.tsx';
import { toneColors } from './tone.ts';

// RatioBar draws a share of a whole as a bar: the known-good part solid, the unknown part hatched (a pattern, not a
// color) and the rest empty. The whole bar is one image whose name carries the same text as the caption. An
// unavailable source or a zero denominator draws an empty track and the word, never an empty-looking 0 percent.
export type RatioBarProps = {
  label: string;
  ratio: Ratio;
  tone?: StatusTone;
  labels?: Partial<RatioLabels>;
};

const HEIGHT = 10;

export function RatioBar({ label, ratio, tone, labels }: RatioBarProps) {
  const theme = useTheme();
  const r = formatRatio(ratio, labels);
  const total = ratio.denominator;
  const observed = r.kind === 'value' || r.kind === 'partial';
  const known = observed ? (ratio.numerator / total) * 100 : 0;
  const unknown = observed ? ((ratio.unknown ?? 0) / total) * 100 : r.kind === 'unknown' && r.reason !== 'invalid' ? 100 : 0;
  const fill = tone ? toneColors(theme, tone).fg : theme.accent;
  const summary = `${label}: ${r.text}`;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={summary} style={{ gap: theme.sp2 }} testID="ratio-bar">
      <View style={[styles.track, { backgroundColor: theme.surfaceSunk, borderColor: theme.borderStrong, borderRadius: theme.rSm }]}>
        <Svg width="100%" height={HEIGHT} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Defs>
            <Pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <Line x1="0" y1="0" x2="0" y2="6" stroke={theme.fg3} strokeWidth="2" />
            </Pattern>
          </Defs>
          {known > 0 && <Rect x="0" y="0" width={`${known}%`} height={HEIGHT} fill={fill} testID="ratio-known" />}
          {unknown > 0 && <Rect x={`${known}%`} y="0" width={`${unknown}%`} height={HEIGHT} fill="url(#hatch)" testID="ratio-unknown" />}
        </Svg>
      </View>
      <Text importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ color: theme.fg2, fontSize: theme.fs1 }}>
        {r.text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ track: { height: HEIGHT + 2, overflow: 'hidden', borderWidth: 1 } });
