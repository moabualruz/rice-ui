import type { ReactNode } from 'react';

// The Button contract: the one props type the web (packages/web/src/ui/Button.tsx) and native
// (packages/native/src/Button.tsx) renderers take (docs/STANDARD.md). It carries the React Aria style names (onPress,
// isDisabled, isPending) plus the names products already pass, so no product call site breaks on the fold:
// - web: onClick (the former HTML button), disabled, type, title, aria-*;
// - native: disabled, onLongPress, accessibilityLabel, accessibilityHint, accessibilityState, testID, ref.
// A prop that only one platform can honour is documented below and ignored by the other renderer.
// The element type parameter is the only platform difference: HTMLButtonElement on web, View on native.

export type ButtonVariant = 'default' | 'primary' | 'ghost' | 'danger';

/** The accessibility state a native product passes; web maps busy, selected and expanded to ARIA. */
export type ButtonAccessibilityState = { busy?: boolean; selected?: boolean; expanded?: boolean; checked?: boolean | 'mixed'; disabled?: boolean };

export type ButtonProps<E = unknown> = {
  children: ReactNode;
  /** Decorative, noninteractive icon at the logical start. The label must make sense without it. */
  leadingIcon?: ReactNode;
  variant?: ButtonVariant;
  /** The dense size on web; native keeps its platform touch target and uses a smaller label. */
  small?: boolean;
  onPress?: () => void;
  /** @deprecated Use onPress. Kept for the former web HTML button; it runs on press on both platforms. */
  onClick?: () => void;
  isDisabled?: boolean;
  /** @deprecated Use isDisabled. */
  disabled?: boolean;
  /** A running action: announced busy and not pressable, but still focusable. */
  isPending?: boolean;
  /** Native only: a long press. Ignored on web. */
  onLongPress?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  /** Web only: the form role of the button ("button" by default). Ignored on native. */
  type?: 'button' | 'submit' | 'reset';
  /** Web only: the tooltip title attribute. Ignored on native. */
  title?: string;
  /** Web only: focus on mount. Ignored on native. */
  autoFocus?: boolean;
  id?: string;
  /** The accessible name when the children do not say it; accessibilityLabel is the native spelling of the same. */
  'aria-label'?: string;
  accessibilityLabel?: string;
  /** Native only: the accessibility hint read after the name. Ignored on web. */
  accessibilityHint?: string;
  accessibilityState?: ButtonAccessibilityState;
  'aria-pressed'?: boolean;
  'aria-expanded'?: boolean;
  /** Web only. Ignored on native. */
  'aria-describedby'?: string;
  /** Web only. Ignored on native. */
  'aria-controls'?: string;
  /** testID on native, data-testid on web. */
  testID?: string;
  /** A React ref to the rendered element (structural, so one React types copy per consumer is not required). */
  ref?: ((instance: E | null) => void) | { current: E | null } | null;
};
