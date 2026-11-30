import type { FederationPanelProps } from '@moabualruz/rice-ui-core/contracts';
import { defaultFederationLabels, federationRowText, neutralize, ownerLink } from '@moabualruz/rice-ui-core/federation';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from './theme.tsx';

// FederationPanel takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { FederationPanelProps } from '@moabualruz/rice-ui-core/contracts';

export function FederationPanel({ view, label, labels = defaultFederationLabels, onOpenOwner }: FederationPanelProps) {
  const t = useTheme();
  return (
    <View accessibilityLabel={label ?? labels.title} style={{ gap: t.sp4 }}>
      <Text role="heading" style={{ color: t.fg, fontSize: t.fs4, fontWeight: '700' }}>
        {label ?? labels.title}
      </Text>
      {view.noSibling ? (
        <Text accessibilityRole="text" style={{ color: t.fg2, fontSize: t.fs2 }}>
          {labels.noSibling}
        </Text>
      ) : null}
      {view.loading ? (
        <Text accessibilityRole="text" style={{ color: t.fg2, fontSize: t.fs2 }}>
          {labels.loading}
        </Text>
      ) : null}
      {!view.loading && view.rows.length === 0 ? <Text style={{ color: t.fg2, fontSize: t.fs2 }}>{labels.empty}</Text> : null}
      {view.rows.map((row) => {
        const link = row.link ? ownerLink(row.link) : undefined;
        return (
          <View key={row.key} style={{ gap: t.sp2, padding: t.sp4, backgroundColor: t.surface2, borderRadius: t.rMd }}>
            <Text accessibilityRole="text" accessibilityLabel={neutralize(federationRowText(row, labels))} style={{ color: t.fg, fontSize: t.fs2 }}>
              {neutralize(federationRowText(row, labels))}
            </Text>
            {link && onOpenOwner && row.state !== 'denied' && row.state !== 'unavailable' && row.state !== 'unsupported-version' ? (
              <>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={neutralize(link.label)}
                  onPress={() => onOpenOwner(link)}
                  style={{ minHeight: 44, justifyContent: 'center' }}
                >
                  <Text style={{ color: t.fg, fontSize: t.fs2, textDecorationLine: 'underline' }}>{neutralize(link.label)}</Text>
                </Pressable>
                <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{labels.ownerAuthentication}</Text>
              </>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
