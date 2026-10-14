import { defaultIntegrationLabels, type IntegrationLabels, type SourceState } from '@moabualruz/rice-ui-core/status';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { Badge } from './Badge.tsx';
import { FreshnessBadge, type FreshnessBadgeProps } from './FreshnessBadge.tsx';

// IntegrationTile is one connected product as the reader needs to judge it (CB-15): product and version, the scope it
// may read, the permission epoch, when it was last observed against its freshness budget and the pending deliveries.
// A value that was not reported is unknown; a zero is shown only when the source said zero. The tile is one
// accessible element whose label lists every field.
export type IntegrationTileProps = {
  product: string;
  version: string | null;
  scope: string | null;
  permissionEpoch: number | string | null;
  pendingDeliveries: number | null;
  freshness: FreshnessBadgeProps;
  state?: SourceState;
  labels?: Partial<IntegrationLabels>;
};

export function IntegrationTile({ product, version, scope, permissionEpoch, pendingDeliveries, freshness, state, labels }: IntegrationTileProps) {
  const theme = useTheme();
  const l = { ...defaultIntegrationLabels, ...labels };
  const rows: [string, string | null][] = [
    [l.version, version],
    [l.scope, scope],
    [l.epoch, permissionEpoch === null ? null : String(permissionEpoch)],
    [l.pending, pendingDeliveries === null ? null : String(pendingDeliveries)],
  ];
  const label = [product, ...rows.map(([term, value]) => `${term} ${value ?? l.notReported}`)].join(', ');
  return (
    <View
      style={[styles.tile, { backgroundColor: theme.surface, borderColor: theme.border, borderRadius: theme.rLg, padding: theme.sp5, gap: theme.sp4 }]}
      testID="integration-tile"
    >
      <View accessible accessibilityRole="text" accessibilityLabel={label} style={{ gap: theme.sp3 }}>
        <Text style={{ color: theme.fg, fontSize: theme.fs3, fontWeight: '700' }}>{product}</Text>
        {rows.map(([term, value]) => (
          <View key={term} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.sp4 }}>
            <Text style={{ color: theme.fg3, fontSize: theme.fs1, fontWeight: '600', textTransform: 'uppercase' }}>{term}</Text>
            {value === null ? (
              <Badge decorative tone="unknown">
                {l.notReported}
              </Badge>
            ) : (
              <Text style={{ color: theme.fg, fontSize: theme.fs2 }}>{value}</Text>
            )}
          </View>
        ))}
      </View>
      <View style={{ gap: theme.sp2 }}>
        <Text style={{ color: theme.fg3, fontSize: theme.fs1, fontWeight: '600', textTransform: 'uppercase' }}>{l.observed}</Text>
        <FreshnessBadge {...freshness} state={freshness.state ?? state} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ tile: { borderWidth: 1 } });
