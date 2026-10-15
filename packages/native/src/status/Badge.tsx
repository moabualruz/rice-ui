import type { StatusTone } from '@moabualruz/rice-ui-core/status';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { toneColors } from './tone.ts';

// Badge is a small labelled chip. With a tone it draws that tone's glyph (a different shape for every tone), so the
// meaning never rests on color: the shape, the color and the product's word. The glyph is hidden from assistive
// technology; the word is the name.
export type BadgeProps = {
  tone?: StatusTone;
  children: ReactNode;
  /** Names the badge when the children are not plain text. */
  accessibilityLabel?: string;
  /** True when an accessible parent already says the word (a status line, a step, a change): the badge is then not a stop of its own. */
  decorative?: boolean;
};

export function Badge({ tone, children, accessibilityLabel, decorative }: BadgeProps) {
  const theme = useTheme();
  const c = toneColors(theme, tone ?? 'neutral');
  const label = accessibilityLabel ?? (typeof children === 'string' || typeof children === 'number' ? String(children) : undefined);
  return (
    <View
      accessible={!decorative}
      importantForAccessibility={decorative ? 'no-hide-descendants' : 'auto'}
      accessibilityElementsHidden={decorative}
      accessibilityLabel={decorative ? undefined : label}
      style={[styles.badge, { backgroundColor: c.bg, borderColor: c.edge, borderRadius: theme.rSm, paddingHorizontal: theme.sp4 }]}
      testID={tone ? `badge-${tone}` : 'badge'}
    >
      {tone && (
        <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.glyph, { color: c.fg }]}>
          {c.glyph}
        </Text>
      )}
      <Text style={{ color: c.fg, fontSize: theme.fs1, fontWeight: '600', flexShrink: 1 }}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%', gap: 4, minHeight: 24, borderWidth: 1 },
  glyph: { fontSize: 12 },
});
