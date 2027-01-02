import type { ButtonProps } from '@moabualruz/rice-ui-core/contracts';
import { useI18n } from '@moabualruz/rice-ui-core/i18n';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useReduceMotion, useTheme } from './theme.tsx';

export type { ButtonProps } from '@moabualruz/rice-ui-core/contracts';

// Button is the native renderer of the shared Button contract (docs/STANDARD.md). It exposes role "button", its name and
// its disabled, busy, selected and expanded state to VoiceOver and TalkBack, keeps the theme minimum target (44 on iOS,
// 48 on Android) and shows pressed and keyboard/switch focus states from the shared tokens. isDisabled and isPending stop
// presses; a pending button stays focusable and is announced busy. Web-only props (type, title, autoFocus,
// aria-describedby, aria-controls) are ignored.
export function Button({
  children,
  leadingIcon,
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
  const reduceMotion = useReduceMotion();
  const direction = useI18n().direction ?? 'inherit';
  const hasIcon = !!leadingIcon && typeof leadingIcon !== 'boolean';
  // Name the button by its words alone: a platform that builds the name from all the text inside would read a text icon too.
  const words = hasIcon && (typeof children === 'string' || typeof children === 'number') ? String(children) : undefined;
  const [focused, setFocused] = useState(false);
  const off = !!(isDisabled ?? disabled);
  const busy = !!isPending || !!accessibilityState?.busy;
  const press = onPress ?? onClick;
  const fill = variant === 'primary' ? t.accent : variant === 'danger' ? t.dangerActionNativeBg : variant === 'ghost' ? 'transparent' : t.surface2;
  const pressedFill = variant === 'primary' ? t.accentPressed : variant === 'danger' ? t.dangerActionNativePressed : t.border;
  const ink = variant === 'primary' ? t.accentFg : variant === 'danger' ? t.dangerActionFg : variant === 'ghost' ? t.fg2 : t.fg;
  const edge = variant === 'danger' ? t.dangerActionBorder : variant === 'default' ? t.borderStrong : 'transparent';
  // On a fill of the focus color, or a filled danger button, the label ink is the color that stays visible on the fill.
  const focusEdge = fill === t.focus || (variant === 'danger' && fill === edge) ? ink : t.focus;
  return (
    <Pressable
      ref={ref}
      nativeID={id}
      testID={testID}
      role="button"
      accessibilityLabel={accessibilityLabel ?? ariaLabel ?? words}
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
        {
          direction,
          minHeight: t.targetMin,
          minWidth: t.targetMin,
          backgroundColor: down && !off && !busy ? pressedFill : fill,
          borderColor: focused ? focusEdge : edge,
          borderRadius: t.rMd,
          paddingHorizontal: t.sp6,
          opacity: off ? 0.55 : 1,
          gap: hasIcon ? t.sp2 : undefined,
        },
        down && !off && !busy && !reduceMotion && styles.pressed,
      ]}
    >
      {hasIcon && (
        <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={styles.icon}>
          {typeof leadingIcon === 'string' || typeof leadingIcon === 'number' ? <Text style={{ color: ink }}>{leadingIcon}</Text> : leadingIcon}
        </View>
      )}
      <Text style={{ color: ink, fontSize: small ? t.fs1 : t.fs2, fontWeight: '600', flexShrink: 1 }}>{children}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, flexDirection: 'row' },
  icon: { alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.97 }] },
});
