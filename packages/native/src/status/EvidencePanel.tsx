import { defaultEvidenceLabels, type EvidenceItem, type EvidenceLabels, unreadReliance } from '@moabualruz/rice-ui-core/status';
import { Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { Badge } from './Badge.tsx';

// EvidencePanel keeps two things apart that dashboards tend to blur (CB-15): the evidence a reader looked at and the
// evidence a decision relied on. Relied on but never read is flagged. Both lists say so explicitly when empty. Each
// section has a header role for heading navigation and each item is one accessible element.
export type EvidencePanelProps = {
  read: EvidenceItem[];
  reliedOn: EvidenceItem[];
  labels?: Partial<EvidenceLabels>;
};

function Section({ title, empty, items, flagged }: { title: string; empty: string; items: EvidenceItem[]; flagged?: { ids: Set<string>; word: string } }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.sp3 }}>
      <Text accessibilityRole="header" style={{ color: theme.fg3, fontSize: theme.fs1, fontWeight: '600', textTransform: 'uppercase' }}>
        {title}
      </Text>
      {items.length === 0 ? (
        <Text style={{ color: theme.fg3, fontSize: theme.fs2 }}>{empty}</Text>
      ) : (
        items.map((item) => {
          const flag = flagged?.ids.has(item.id) ? flagged.word : undefined;
          return (
            <View
              key={item.id}
              accessible
              accessibilityRole="text"
              accessibilityLabel={[item.label, item.revision, flag].filter(Boolean).join(', ')}
              style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.sp3 }}
            >
              <Text style={{ color: theme.fg, fontSize: theme.fs2 }}>{item.label}</Text>
              {item.revision && <Text style={{ color: theme.fg3, fontSize: theme.fs1 }}>{item.revision}</Text>}
              {flag && (
                <Badge decorative tone="warn">
                  {flag}
                </Badge>
              )}
            </View>
          );
        })
      )}
    </View>
  );
}

export function EvidencePanel({ read, reliedOn, labels }: EvidencePanelProps) {
  const theme = useTheme();
  const l = { ...defaultEvidenceLabels, ...labels };
  return (
    <View style={{ gap: theme.sp7 }} testID="evidence-panel">
      <Section title={l.read} empty={l.nothingRead} items={read} />
      <Section title={l.reliedOn} empty={l.nothingReliedOn} items={reliedOn} flagged={{ ids: unreadReliance(read, reliedOn), word: l.unread }} />
    </View>
  );
}
