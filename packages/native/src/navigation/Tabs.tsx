import type { TabsProps } from '@moabualruz/rice-ui-core/contracts';
import { useI18n } from '@moabualruz/rice-ui-core/i18n';
import * as Primitive from '@rn-primitives/tabs';
import { Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';

// Tabs on @rn-primitives/tabs (its native path: React Native views with the tablist, tab and tabpanel roles and the
// selected and disabled states). It needs no PortalHost: nothing is portalled. Only the selected panel is mounted. The
// row mirrors in right-to-left through `direction` on the root. The web renderer (packages/web/src/navigation/Tabs.tsx)
// takes the same props.

// Tabs takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { TabItem, TabsProps } from '@moabualruz/rice-ui-core/contracts';

export function Tabs({ label, value, onChange, items, isDisabled, readOnlyReason, testID = 'tabs' }: TabsProps) {
  const t = useTheme();
  const direction = useI18n().direction ?? 'inherit';
  return (
    <Primitive.Root
      value={value}
      onValueChange={(id) => {
        if (!readOnlyReason && !isDisabled && !items.find((item) => item.id === id)?.disabled) onChange(id);
      }}
      style={{ direction, gap: t.sp4 }}
    >
      <Primitive.List testID={testID} accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp2, borderBottomWidth: 1, borderBottomColor: t.border }}>
        {items.map((item) => {
          const selected = item.id === value;
          const disabled = !!(item.disabled || isDisabled);
          return (
            <Primitive.Trigger
              key={item.id}
              value={item.id}
              disabled={disabled}
              accessibilityLabel={item.label}
              accessibilityHint={readOnlyReason}
              testID={`${testID}-tab-${item.id}`}
              style={{
                minHeight: Math.max(t.controlMd, t.targetMin),
                minWidth: Math.max(t.controlMd, t.targetMin),
                justifyContent: 'center',
                paddingHorizontal: t.sp5,
                borderBottomWidth: 2,
                borderBottomColor: selected ? t.accent : 'transparent',
                opacity: disabled ? 0.55 : 1,
              }}
            >
              <Text style={{ color: selected ? t.fg : t.fg2, fontSize: t.fs2, fontWeight: '600' }}>{item.label}</Text>
            </Primitive.Trigger>
          );
        })}
      </Primitive.List>
      {readOnlyReason ? <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{readOnlyReason}</Text> : null}
      {items.map((item) => (
        <Primitive.Content key={item.id} value={item.id} accessibilityLabel={item.label} testID={`${testID}-panel-${item.id}`}>
          <View style={{ gap: t.sp4 }}>{item.content}</View>
        </Primitive.Content>
      ))}
    </Primitive.Root>
  );
}
