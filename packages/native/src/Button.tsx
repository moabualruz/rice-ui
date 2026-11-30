import type { ButtonProps } from '@moabualruz/rice-ui-core/contracts';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, type View } from 'react-native';

import { useTheme } from './theme.tsx';

export type { ButtonProps } from '@moabualruz/rice-ui-core/contracts';

// Button is the native renderer of the shared Button contract (docs/STANDARD.md). It exposes role "button", its name and
// its disabled, busy, selected and expanded state to VoiceOver and TalkBack, keeps a 44 point minimum target (iOS) and
// shows pressed and keyboard/switch focus states from the shared tokens. isDisabled and isPending stop presses; a pending
// button stays focusable and is announced busy. Web-only props (type, title, autoFocus, aria-describedby, aria-controls) are ignored.
export function Button({
  children,
  variant = 'default',
  small,
  onPress,
  onClick,
  isDisabled,
  disabled,
  isPending,
  onLongPress,
  onFocus,
  onBlur,
  id,
  'aria-label': ariaLabel,
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  'aria-pressed': pressed,
  'aria-expanded': expanded,
  testID,
  ref,
}: ButtonProps<View>) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const off = !!(isDisabled ?? disabled);
  const busy = !!isPending || !!accessibilityState?.busy;
  const press = onPress ?? onClick;
  const fill = variant === 'primary' ? t.accent : variant === 'ghost' ? 'transparent' : t.surface2;
  const ink = variant === 'primary' ? t.accentFg : variant === 'danger' ? t.danger : variant === 'ghost' ? t.fg2 : t.fg;
  const edge = variant === 'danger' ? t.danger : variant === 'default' ? t.borderStrong : 'transparent';
  return (
    <Pressable
      ref={ref}
      nativeID={id}
      testID={testID}
      role="button"
      accessibilityLabel={accessibilityLabel ?? ariaLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{
        ...accessibilityState,
        disabled: off,
        busy,
        ...(pressed === undefined ? {} : { selected: pressed }),
        ...(expanded === undefined ? {} : { expanded }),
      }}
      disabled={off}
      onPress={busy || !press ? undefined : () => press()}
      onLongPress={busy || !onLongPress ? undefined : () => onLongPress()}
      onFocus={() => {
        setFocused(true);
        onFocus?.();
      }}
      onBlur={() => {
        setFocused(false);
        onBlur?.();
      }}
      style={({ pressed: down }) => [
        styles.base,
        { backgroundColor: down ? t.border : fill, borderColor: focused ? t.focus : edge, borderRadius: t.rMd, paddingHorizontal: t.sp6, opacity: off ? 0.55 : 1 },
        down && styles.pressed,
      ]}
    >
      <Text style={{ color: ink, fontSize: small ? t.fs1 : t.fs2, fontWeight: '600' }}>{children}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  pressed: { transform: [{ scale: 0.97 }] },
});
