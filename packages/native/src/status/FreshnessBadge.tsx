import { describeFreshness, type Freshness, type FreshnessInput, type FreshnessLabels, type StatusTone } from '@moabualruz/rice-ui-core/status';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { Badge } from './Badge.tsx';

// FreshnessBadge shows how old a reading is against its budget. It is one accessible element whose label is the
// state, the relative and the absolute time and the budget, so VoiceOver and TalkBack read all of it in one stop and
// never depend on color. Fresh uses the neutral tone: freshness says the reading is current, not that it is healthy.
const freshnessTone: Record<Freshness, StatusTone> = { fresh: 'neutral', stale: 'stale', unknown: 'unknown', partial: 'partial' };

export type FreshnessBadgeProps = Omit<FreshnessInput, 'now'> & {
  /** The clock the age is measured against; defaults to the render time. */
  now?: Date | number;
  labels?: Partial<FreshnessLabels>;
};

export function FreshnessBadge({ now, labels, ...input }: FreshnessBadgeProps) {
  const theme = useTheme();
  const d = describeFreshness({ ...input, now: now ?? Date.now() }, labels);
  return (
    <View accessible accessibilityLabel={d.label} style={styles.row} testID={`freshness-${d.freshness}`}>
      <Badge tone={freshnessTone[d.freshness]} accessibilityLabel={d.word}>
        {d.word}
      </Badge>
      <Text style={{ color: theme.fg3, fontSize: theme.fs1 }}>{d.relative}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 } });
