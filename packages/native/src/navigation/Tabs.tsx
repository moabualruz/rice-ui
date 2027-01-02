import type { TabsProps } from '@moabualruz/rice-ui-core/contracts';
import { useI18n } from '@moabualruz/rice-ui-core/i18n';
import * as Primitive from '@rn-primitives/tabs';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';

// Tabs on @rn-primitives/tabs (its native path: React Native views with the tablist, tab and tabpanel roles and the
// selected and disabled states). It needs no PortalHost: nothing is portalled. Only the selected panel is mounted. The
// row mirrors in right-to-left through `direction` on the root. The web renderer (packages/web/src/navigation/Tabs.tsx)
// takes the same props.

// Tabs takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { TabItem, TabsProps } from '@moabualruz/rice-ui-core/contracts';

export interface TabsHandle {
  focus: () => void;
}

export const Tabs = forwardRef<TabsHandle, TabsProps>(function Tabs(
  {
    label,
    value,
    onChange,
    selectedKey,
    defaultSelectedKey,
    onSelectionChange,
    items,
    orientation = 'horizontal',
    isDisabled,
    readOnlyReason,
    testID = 'tabs',
  },
  ref,
) {
  const t = useTheme();
  const direction = useI18n().direction ?? 'inherit';
  const activeTriggerRef = useRef<View | null>(null);
  const [localValue, setLocalValue] = useState(defaultSelectedKey);
  const controlled = value ?? selectedKey;
  const active = controlled ?? localValue ?? items.find((item) => !item.disabled && !item.isDisabled)?.id ?? '';
  const activeDisabled = !!isDisabled || items.some((item) => item.id === active && (item.disabled || item.isDisabled));
  useImperativeHandle(
    ref,
    () => ({
      focus() {
        if (activeDisabled) return;
        const tag = activeTriggerRef.current ? findNodeHandle(activeTriggerRef.current) : null;
        if (tag) AccessibilityInfo.setAccessibilityFocus(tag);
      },
    }),
    [activeDisabled],
  );
  const vertical = orientation === 'vertical';
  return (
    <Primitive.Root
      value={active}
      onValueChange={(id) => {
        const item = items.find((candidate) => candidate.id === id);
        if (readOnlyReason || isDisabled || !item || item.disabled || item.isDisabled) return;
        if (controlled === undefined) setLocalValue(id);
        (onChange ?? onSelectionChange)?.(id);
      }}
      style={{ direction, gap: t.sp4, flexDirection: vertical ? 'row' : 'column' }}
    >
      <Primitive.List
        testID={testID}
        accessibilityLabel={label}
        style={{
          flexDirection: vertical ? 'column' : 'row',
          flexWrap: vertical ? 'nowrap' : 'wrap',
          gap: t.sp1,
          padding: 3,
          borderRadius: t.rMd,
          backgroundColor: t.surfaceSunk,
          borderWidth: 1,
          borderColor: t.border,
        }}
      >
        {items.map((item) => {
          const selected = item.id === active;
          const disabled = !!(item.disabled || item.isDisabled || isDisabled);
          return (
            <Primitive.Trigger
              key={item.id}
              ref={selected && !disabled ? (activeTriggerRef as never) : undefined}
              value={item.id}
              disabled={disabled}
              accessibilityLabel={typeof item.label === 'string' && !item.addon ? item.label : undefined}
              accessibilityHint={readOnlyReason}
              testID={`${testID}-tab-${item.id}`}
              style={{
                minHeight: Math.max(t.controlMd, t.targetMin),
                minWidth: Math.max(t.controlMd, t.targetMin),
                justifyContent: 'center',
                paddingHorizontal: t.sp5,
                borderRadius: t.rSm,
                backgroundColor: selected ? t.surface : 'transparent',
                borderWidth: 1,
                borderColor: selected ? t.borderStrong : 'transparent',
                borderBottomWidth: 2,
                borderBottomColor: selected ? t.accent : 'transparent',
                opacity: disabled ? 0.55 : 1,
              }}
            >
              <Text style={{ color: selected ? t.fg : t.fg2, fontSize: t.fs2, fontWeight: '600' }}>{item.label}</Text>
              {typeof item.addon === 'string' || typeof item.addon === 'number' ? <Text>{item.addon}</Text> : item.addon}
            </Primitive.Trigger>
          );
        })}
      </Primitive.List>
      {readOnlyReason ? <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{readOnlyReason}</Text> : null}
      {items.map((item) => (
        <Primitive.Content
          key={item.id}
          value={item.id}
          accessibilityLabel={typeof item.label === 'string' && !item.addon ? item.label : undefined}
          testID={`${testID}-panel-${item.id}`}
        >
          <View style={{ gap: t.sp4 }}>{item.content}</View>
        </Primitive.Content>
      ))}
    </Primitive.Root>
  );
});
