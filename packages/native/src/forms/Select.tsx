import { useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, Pressable, Text, View } from 'react-native';
import { Drawer } from '../overlays/Drawer.tsx';
import { useTheme } from '../theme.tsx';
import { useAnnounceError } from './announce.ts';
import { FieldDescription, FieldErrorText, FieldLabel, hintOf } from './Chrome.tsx';
import { defaultFormLabels, type FormLabels } from './labels.ts';

// Select is a trigger that opens a sheet of options. The trigger is a button named by the label and the chosen value, with
// the expanded state; each option is a radio with the checked state; choosing closes the sheet and puts screen reader
// focus back on the trigger. Back (Android) and the escape gesture (iOS) close the sheet the same way.
export type Option = { id: string; label: string; isDisabled?: boolean };

export type SelectProps = {
  label: string;
  items: Option[];
  selectedKey: string | null;
  onSelectionChange: (key: string) => void;
  description?: string;
  error?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  placeholder?: string;
  labels?: Partial<FormLabels>;
};

export function Select({ label, items, selectedKey, onSelectionChange, description, error, isRequired, isDisabled, placeholder, labels }: SelectProps) {
  const t = useTheme();
  const l = { ...defaultFormLabels, ...labels };
  const [open, setOpen] = useState(false);
  const trigger = useRef<View>(null);
  useAnnounceError(error, l.errorPrefix);
  const selected = items.find((i) => i.id === selectedKey);
  const value = selected?.label ?? placeholder ?? l.selectPlaceholder;
  const close = () => {
    setOpen(false);
    // Give the modal a moment to leave, then put screen reader focus back where it was.
    setTimeout(() => {
      const tag = trigger.current ? findNodeHandle(trigger.current) : null;
      if (tag) AccessibilityInfo.setAccessibilityFocus(tag);
    }, 400);
  };
  return (
    <View style={{ gap: t.sp2 }} testID="select">
      <FieldLabel required={isRequired} requiredLabel={l.required}>
        {label}
      </FieldLabel>
      <Pressable
        ref={trigger}
        role="button"
        accessibilityLabel={`${label}, ${value}${isRequired ? `, ${l.required}` : ''}`}
        accessibilityHint={hintOf(description, error, l.errorPrefix) ?? l.selectHint}
        accessibilityState={{ expanded: open, disabled: !!isDisabled }}
        disabled={isDisabled}
        onPress={() => setOpen(true)}
        style={{
          minHeight: 44,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: t.sp3,
          paddingHorizontal: t.sp5,
          borderWidth: 2,
          borderRadius: t.rMd,
          borderColor: error ? t.danger : t.borderStrong,
          backgroundColor: t.surfaceSunk,
          opacity: isDisabled ? 0.55 : 1,
        }}
        testID="select-trigger"
      >
        <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: selected ? t.fg : t.fg3, fontSize: t.fs2, flexShrink: 1 }}>
          {value}
        </Text>
        <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: t.fg3 }}>
          {'▾'}
        </Text>
      </Pressable>
      <FieldDescription>{description}</FieldDescription>
      <FieldErrorText>{error}</FieldErrorText>
      <Drawer visible={open} title={label} closeLabel={l.close} onClose={close}>
        <View role="radiogroup" accessibilityLabel={label} style={{ gap: t.sp1 }} testID="select-options">
          {items.map((item) => {
            const on = item.id === selectedKey;
            return (
              <Pressable
                key={item.id}
                role="radio"
                accessibilityLabel={item.label}
                accessibilityState={{ checked: on, disabled: !!item.isDisabled }}
                disabled={item.isDisabled}
                onPress={() => {
                  onSelectionChange(item.id);
                  close();
                }}
                style={{
                  minHeight: 44,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: t.sp4,
                  paddingHorizontal: t.sp4,
                  borderRadius: t.rSm,
                  opacity: item.isDisabled ? 0.55 : 1,
                  backgroundColor: on ? t.surface2 : 'transparent',
                }}
                testID={`option-${item.id}`}
              >
                <Text accessibilityElementsHidden importantForAccessibility="no" style={{ width: 20, color: t.accentText, fontWeight: '700' }}>
                  {on ? '✓' : ''}
                </Text>
                <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: t.fg, fontSize: t.fs2, flexShrink: 1 }}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Drawer>
    </View>
  );
}
