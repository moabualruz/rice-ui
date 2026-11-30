import { defaultPageStatusLabels, type PageHeadingProps, type PageSectionProps, type PageStatusProps, type PageTextProps } from '@moabualruz/rice-ui-core/contracts';
import { useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';

// Page layout roles shared with the web (packages/web/src/page/Page.tsx). PageHeading has the header role at every level,
// so VoiceOver's and TalkBack's heading navigation reach it; React Native exposes no heading level. Every root sets
// `direction` from the I18nProvider (or inherits the app direction outside one), so the text aligns to the reading start.

// The page roles take the shared contracts from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { PageHeadingProps, PageSectionProps, PageStatusLabels, PageStatusProps, PageTextProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultPageStatusLabels };

const useDirectionStyle = () => ({ direction: useI18n().direction ?? ('inherit' as const) });

export function PageHeading({ children, level = 1 }: PageHeadingProps) {
  const t = useTheme();
  const fontSize = level === 1 ? t.fs5 : level === 2 ? t.fs4 : t.fs3;
  return (
    <Text role="heading" accessibilityRole="header" style={[useDirectionStyle(), { color: t.fg, fontSize, lineHeight: fontSize * t.lhTight, fontWeight: '700' }]}>
      {children}
    </Text>
  );
}

export function PageText({ children, variant = 'body', testID }: PageTextProps) {
  const t = useTheme();
  const support = variant === 'support';
  const fontSize = support ? t.fs1 : t.fs2;
  return (
    <Text testID={testID} style={[useDirectionStyle(), { color: support ? t.fg2 : t.fg, fontSize, lineHeight: fontSize * t.lhBody }]}>
      {children}
    </Text>
  );
}

// `readable` caps the measure on the web; a phone column is already narrower than the measure, so native ignores it.
export function PageSection({ children, label, testID }: PageSectionProps) {
  const t = useTheme();
  return (
    <View testID={testID} accessibilityLabel={label} role={label ? 'group' : undefined} style={[useDirectionStyle(), { gap: t.sp5, minWidth: 0 }]}>
      {children}
    </View>
  );
}

export function PageStatus({ children, labels, testID }: PageStatusProps) {
  const t = useTheme();
  const l = useLabels('pageStatus', labels);
  return (
    <View testID={testID} accessibilityLabel={l.name} accessibilityRole="summary" style={[useDirectionStyle(), { paddingVertical: t.sp3 }]}>
      <PageText variant="support">{children}</PageText>
    </View>
  );
}
