import { Switch as NativeSwitch, Pressable, Text } from 'react-native';

import { useTheme } from '../theme.tsx';

// Switch is the platform switch with a visible label. The control is one accessibility element named by the label with
// its on or off state; pressing the label toggles it, as on the web.
export type SwitchProps = {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  isDisabled?: boolean;
};

export function Switch({ label, value, onValueChange, isDisabled }: SwitchProps) {
  const t = useTheme();
  return (
    <Pressable
      accessible={false}
      disabled={isDisabled}
      onPress={() => onValueChange(!value)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: t.sp5, minHeight: 44, opacity: isDisabled ? 0.55 : 1 }}
      testID="switch"
    >
      <NativeSwitch
        value={value}
        onValueChange={onValueChange}
        disabled={isDisabled}
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityState={{ checked: value, disabled: !!isDisabled }}
        trackColor={{ false: t.borderStrong, true: t.accent }}
        thumbColor={value ? t.accentFg : t.fg2}
      />
      <Text accessibilityElementsHidden importantForAccessibility="no" style={{ color: t.fg, fontSize: t.fs2, flexShrink: 1 }}>
        {label}
      </Text>
    </Pressable>
  );
}
