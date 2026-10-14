import { defaultRatioLabels, formatRatio, type RatioLabels, type SourceState } from '@moabualruz/rice-ui-core/status';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { FreshnessBadge, type FreshnessBadgeProps } from './FreshnessBadge.tsx';

// MetricTile is one number with its honesty attached: the denominator it is out of, how many items are unknown and
// when the source was last observed. A missing value, an unavailable or denied source and a count whose every item is
// unknown show a word, never 0; a zero appears only for an observed zero.
export type MetricTileProps = {
  label: string;
  /** The observed value. null means the source gave none, which is shown as unknown, never as 0. */
  value: number | null;
  denominator?: number;
  unknown?: number;
  unit?: string;
  state?: SourceState;
  freshness: FreshnessBadgeProps;
  labels?: Partial<RatioLabels>;
};

export function MetricTile({ label, value, denominator, unknown, unit, state, freshness, labels }: MetricTileProps) {
  const theme = useTheme();
  const missing = formatRatio({ numerator: 0, denominator: 1, state: state === 'denied' ? 'denied' : 'unavailable' }, labels).text;
  const unknownWord = formatRatio({ numerator: 0, denominator: 1, unknown: 1 }, labels).text;
  const ratio = denominator === undefined || value === null ? undefined : formatRatio({ numerator: value, denominator, unknown, state }, labels);
  let word: string | undefined;
  if (state === 'unavailable' || state === 'denied') word = missing;
  else if (value === null) word = unknownWord;
  else if (ratio && (ratio.kind === 'unknown' || ratio.kind === 'none')) word = ratio.text;
  const unknownCount = unknown ? (labels?.unknownCount ?? defaultRatioLabels.unknownCount)(unknown) : undefined;
  const detail = word !== undefined ? undefined : ratio ? `${ratio.text}${unit ?? ''}` : unknownCount;
  const shown = word ?? (ratio ? `${value}` : `${value}${unit ?? ''}`);
  return (
    <View
      accessible={false}
      style={[styles.tile, { backgroundColor: theme.surface, borderColor: theme.border, borderRadius: theme.rLg, padding: theme.sp5, gap: theme.sp3 }]}
      testID="metric-tile"
    >
      <View
        accessible
        accessibilityRole="text"
        accessibilityLabel={[label, word ?? ratio?.text ?? shown, ratio ? undefined : unknownCount].filter(Boolean).join(', ')}
        style={{ gap: theme.sp2 }}
      >
        <Text style={{ color: theme.fg2, fontSize: theme.fs1, fontWeight: '600', textTransform: 'uppercase' }}>{label}</Text>
        <Text style={{ color: word !== undefined ? theme.fg2 : theme.fg, fontSize: word !== undefined ? theme.fs4 : theme.fs5, fontWeight: '700' }}>
          {shown}
          {ratio && <Text style={{ color: theme.fg3, fontSize: theme.fs2, fontWeight: '400' }}> / {denominator}</Text>}
        </Text>
        {detail !== undefined && <Text style={{ color: theme.fg2, fontSize: theme.fs1 }}>{detail}</Text>}
      </View>
      <FreshnessBadge {...freshness} state={freshness.state ?? state} />
    </View>
  );
}

const styles = StyleSheet.create({ tile: { borderWidth: 1 } });
