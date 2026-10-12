import { type ReactNode, type Ref, useState } from 'react';
import { Pressable, type PressableProps, StyleSheet, Text, type View } from 'react-native';

import { useTheme } from './theme.tsx';

export type ButtonProps = Omit<PressableProps, 'children' | 'style' | 'role'> & {
  children: ReactNode;
  variant?: 'default' | 'primary' | 'ghost' | 'danger';
  accessibilityLabel?: string;
  /** The Pressable, so an overlay can return screen reader focus to it (returnFocusRef). */
  ref?: Ref<View>;
};

// Button exposes role "button", its name and its disabled/busy state to VoiceOver and TalkBack, keeps a
// 44 point minimum target (iOS) and shows pressed and keyboard/switch focus states from the shared tokens.
export function Button({ children, variant = 'default', disabled, accessibilityLabel, accessibilityState, ref, ...rest }: ButtonProps) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const fill = variant === 'primary' ? t.accent : variant === 'ghost' ? 'transparent' : t.surface2;
  const ink = variant === 'primary' ? t.accentFg : variant === 'danger' ? t.danger : variant === 'ghost' ? t.fg2 : t.fg;
  const edge = variant === 'danger' ? t.danger : variant === 'default' ? t.borderStrong : 'transparent';
  return (
    <Pressable
      {...rest}
      ref={ref}
      role="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ ...accessibilityState, disabled: !!disabled }}
      disabled={disabled}
      onFocus={(e) => {
        setFocused(true);
        rest.onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        rest.onBlur?.(e);
      }}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: pressed ? t.border : fill, borderColor: focused ? t.focus : edge, borderRadius: t.rMd, paddingHorizontal: t.sp6, opacity: disabled ? 0.55 : 1 },
        pressed && styles.pressed,
      ]}
    >
      <Text style={{ color: ink, fontSize: t.fs2, fontWeight: '600' }}>{children}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  pressed: { transform: [{ scale: 0.97 }] },
});
