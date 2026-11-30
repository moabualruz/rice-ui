import type { PageDiagnosticsProps } from '@moabualruz/rice-ui-core/contracts';
import { useI18n } from '@moabualruz/rice-ui-core/i18n';
import { View } from 'react-native';

import { DensityScope, useTheme } from '../theme.tsx';
import { PageText } from './Page.tsx';

// PageDiagnostics on native: a labelled group for fixture or debug controls, with a top rule and its label as support
// text, rendered in the compact density (DensityScope) whatever the app density is.

// PageDiagnostics takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { PageDiagnosticsProps } from '@moabualruz/rice-ui-core/contracts';

export function PageDiagnostics({ label, children, testID }: PageDiagnosticsProps) {
  const t = useTheme();
  const direction = useI18n().direction ?? 'inherit';
  return (
    <DensityScope density="compact">
      <View testID={testID} role="group" accessibilityLabel={label} style={{ direction, gap: t.sp3, paddingVertical: t.sp5, borderTopWidth: 1, borderTopColor: t.border }}>
        <PageText variant="support">{label}</PageText>
        {children}
      </View>
    </DensityScope>
  );
}
