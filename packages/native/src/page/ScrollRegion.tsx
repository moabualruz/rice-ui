import type { ScrollRegionProps } from '@moabualruz/rice-ui-core/contracts';
import { useI18n } from '@moabualruz/rice-ui-core/i18n';
import { ScrollView, View } from 'react-native';

// ScrollRegion on native: a labelled box with a nested ScrollView that owns the height cap (a View's overflow does not
// scroll). With a role the outer box keeps the role and the name and the rows scroll inside it. `element` is web only.

// ScrollRegion takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { ScrollRegionProps } from '@moabualruz/rice-ui-core/contracts';

const NATIVE_ROLE = { listbox: 'list', radiogroup: 'radiogroup' } as const;

export function ScrollRegion({ label, maxHeight, role, children, testID }: ScrollRegionProps) {
  const direction = useI18n().direction ?? 'inherit';
  return (
    <View testID={testID} accessibilityLabel={label} role={role ? NATIVE_ROLE[role] : undefined} style={{ direction }}>
      <ScrollView nestedScrollEnabled style={{ maxHeight, flexGrow: 0 }} testID={testID ? `${testID}-scroll` : undefined}>
        {children}
      </ScrollView>
    </View>
  );
}
