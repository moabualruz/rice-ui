import { type ConfigLabels, displayValue, type PlannedChange } from '@moabualruz/rice-ui-core/config';
import { Text, View } from 'react-native';
import { Badge } from '../status/Badge.tsx';
import { useTheme } from '../theme.tsx';

// ChangeList lists the pending changes as the plan contract does. Each change is one accessibility element whose label
// reads kind, key, before and after; a secret change shows the reference only, never a value.
function refOf(value: unknown): unknown {
  return typeof value === 'object' && value !== null && 'ref' in value ? (value as { ref: unknown }).ref : value;
}

export function ChangeList({ changes, labels }: { changes: PlannedChange[]; labels: ConfigLabels }) {
  const t = useTheme();
  if (changes.length === 0) return <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{labels.noChanges}</Text>;
  const kind = { added: labels.changeAdded, changed: labels.changeChanged, removed: labels.changeRemoved };
  return (
    <View accessibilityLabel={labels.pendingChanges(changes.length)} style={{ gap: t.sp3 }} testID="change-list">
      {changes.map((change) => {
        const before = change.kind === 'added' ? undefined : displayValue(refOf(change.before), labels.noValue);
        const after = change.kind === 'removed' ? undefined : displayValue(refOf(change.after), labels.noValue);
        const parts = [kind[change.kind], change.key, before, after, change.secret ? `(${labels.secretRedacted})` : undefined].filter(Boolean);
        return (
          <View
            key={change.key}
            accessible
            accessibilityLabel={parts.join(' ')}
            style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.sp3 }}
            testID={`change-${change.key}`}
          >
            <Badge decorative tone={change.kind === 'removed' ? 'danger' : change.kind === 'added' ? 'success' : 'info'}>
              {kind[change.kind]}
            </Badge>
            <Text style={{ color: t.fg, fontSize: t.fs1, fontFamily: 'Menlo' }}>{change.key}</Text>
            {before !== undefined && <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{before}</Text>}
            {change.kind === 'changed' && <Text style={{ color: t.fg3 }}>{'→'}</Text>}
            {after !== undefined && <Text style={{ color: t.fg, fontSize: t.fs1 }}>{after}</Text>}
            {change.secret && <Text style={{ color: t.fg3, fontSize: t.fs1 }}>({labels.secretRedacted})</Text>}
          </View>
        );
      })}
    </View>
  );
}
