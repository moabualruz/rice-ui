import type { StatusMatrixItem } from '@moabualruz/rice-ui-core/status';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { Badge } from './Badge.tsx';

// StatusMatrix lays several statuses out, each with its own label, tone, word and detail. It never folds them into
// one: completeness, a policy result and an advisory (CB-02), or a forge approval, a Rice policy result and coverage
// (CB-09), stay separate statements from separate authorities. Each status is one accessible element.
export type StatusMatrixProps = {
  /** Names the collection through its visible accessible heading; required. */
  accessibilityLabel: string;
  items: StatusMatrixItem<string>[];
};

export function StatusMatrix({ items, accessibilityLabel }: StatusMatrixProps) {
  const theme = useTheme();
  return (
    <View style={[styles.grid, { gap: theme.sp5 }]} testID="status-matrix">
      <Text accessible accessibilityRole="header" style={{ color: theme.fg, fontSize: theme.fs2, fontWeight: '600' }}>
        {accessibilityLabel}
      </Text>
      {items.map((item) => (
        <View key={item.id} accessible accessibilityLabel={[item.label, item.word, item.detail].filter(Boolean).join(', ')} style={{ gap: theme.sp3 }} testID={`status-${item.id}`}>
          <Text style={{ color: theme.fg3, fontSize: theme.fs1, fontWeight: '600', textTransform: 'uppercase' }}>{item.label}</Text>
          <Badge decorative tone={item.tone}>
            {item.word}
          </Badge>
          {item.detail !== undefined && <Text style={{ color: theme.fg2, fontSize: theme.fs1 }}>{item.detail}</Text>}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ grid: { flexDirection: 'column' } });
