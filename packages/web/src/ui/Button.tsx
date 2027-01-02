import type { ButtonProps, ButtonVariant } from '@moabualruz/rice-ui-core/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

import { bp } from './media.stylex';

export type { ButtonProps } from '@moabualruz/rice-ui-core/contracts';

// Button is the web renderer of the shared Button contract (docs/STANDARD.md). It is a plain HTML button styled by static
// StyleX classes, so it stays inside the strict-CSP subset (docs/CSP.md): no React Aria usePress and no runtime style.
// It takes the React Aria style props (onPress, isDisabled, isPending) and still accepts the former onClick and disabled.
// isPending keeps the button focusable, says aria-disabled and aria-busy, and ignores presses. Native-only props
// (onLongPress, accessibilityHint) are ignored. Overlays that need a React Aria pressable trigger render the same look
// through the internal TriggerButton (packages/web/src/aria/TriggerButton.tsx).

const b = stylex.create({
  btn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.sp3,
    minHeight: '34px',
    maxWidth: '100%',
    paddingBlock: 0,
    paddingInline: t.sp6,
    borderWidth: 0,
    borderRadius: t.rMd,
    fontFamily: 'inherit',
    fontSize: 'inherit',
    fontWeight: t.fwEmph,
    letterSpacing: t.trackUi,
    textAlign: 'center',
    overflowWrap: 'anywhere',
    cursor: { default: 'pointer', ':disabled': 'not-allowed' },
    opacity: { default: 1, ':disabled': 0.55 },
    backgroundColor: { default: t.surface, [bp.hover]: { default: t.surface, ':hover': t.surface2 } },
    color: t.fg,
    boxShadow: {
      default: `${t.shadow1}, inset 0 0 0 1px ${t.borderStrong}`,
      [bp.hover]: { default: `${t.shadow1}, inset 0 0 0 1px ${t.borderStrong}`, ':hover': `${t.shadow1}, inset 0 0 0 1px ${t.accent}` },
    },
    transform: { default: null, ':active': 'scale(0.97)' },
    transitionProperty: 'transform, background-color, box-shadow, color',
    transitionDuration: t.durFast,
    transitionTimingFunction: t.easeOut,
  },
  primary: {
    backgroundColor: {
      default: t.accent,
      ':active': t.accentPressed,
      [bp.hover]: { default: t.accent, ':hover': t.accentHover, ':active': t.accentPressed },
    },
    color: t.accentFg,
    boxShadow: `${t.shadow1}, inset 0 0 0 1px ${t.accent}`,
  },
  ghost: {
    backgroundColor: { default: 'transparent', [bp.hover]: { default: 'transparent', ':hover': t.surface2 } },
    color: { default: t.fg2, [bp.hover]: { default: t.fg2, ':hover': t.fg } },
    boxShadow: {
      default: `inset 0 0 0 1px ${t.border}`,
      [bp.hover]: { default: `inset 0 0 0 1px ${t.border}`, ':hover': `inset 0 0 0 1px ${t.borderStrong}` },
    },
  },
  danger: {
    backgroundColor: { default: t.dangerActionBg, [bp.hover]: { default: t.dangerActionBg, ':hover': t.dangerActionHover } },
    color: t.dangerActionFg,
    boxShadow: `inset 0 0 0 1px ${t.dangerActionBorder}`,
  },
  small: { minHeight: '28px', paddingInline: t.sp5, fontSize: t.fs1 },
  pending: { cursor: 'progress', opacity: 0.8 },
  icon: { display: 'inline-flex', alignItems: 'center', flexShrink: 0 },
});

/** buttonStyle is the one look of every kit button, the plain one here and the internal React Aria trigger. */
export function buttonStyle(variant: ButtonVariant = 'default', small?: boolean, isPending?: boolean) {
  return stylex.props(b.btn, variant === 'primary' && b.primary, variant === 'ghost' && b.ghost, variant === 'danger' && b.danger, small && b.small, isPending && b.pending);
}

export function buttonType(type: ButtonProps['type'] = 'button', isPending?: boolean) {
  return isPending ? 'button' : type;
}

/** renderLeadingIcon renders a leading icon as decorative inside the button gap, and nothing when absent. */
export function renderLeadingIcon(leadingIcon: ReactNode) {
  return leadingIcon && typeof leadingIcon !== 'boolean' ? (
    <span aria-hidden="true" {...stylex.props(b.icon)}>
      {leadingIcon}
    </span>
  ) : null;
}

/** ariaFromState maps the native accessibility state a product passes to the ARIA attributes web understands. */
export function ariaFromState(props: Pick<ButtonProps, 'accessibilityState' | 'aria-pressed' | 'aria-expanded' | 'isPending'>) {
  const state = props.accessibilityState ?? {};
  return {
    'aria-pressed': props['aria-pressed'] ?? state.selected,
    'aria-expanded': props['aria-expanded'] ?? state.expanded,
    'aria-busy': props.isPending || state.busy ? true : undefined,
  };
}

export function Button({
  children,
  leadingIcon,
  variant,
  small,
  onPress,
  onClick,
  isDisabled,
  disabled,
  isPending,
  onFocus,
  onBlur,
  type,
  title,
  autoFocus,
  id,
  'aria-label': ariaLabel,
  accessibilityLabel,
  accessibilityState,
  'aria-pressed': ariaPressed,
  'aria-expanded': ariaExpanded,
  'aria-describedby': describedBy,
  'aria-controls': controls,
  testID,
  ref,
}: ButtonProps<HTMLButtonElement>) {
  const press = onPress ?? onClick;
  return (
    <button
      ref={ref}
      type={buttonType(type, isPending)}
      id={id}
      title={title}
      // biome-ignore lint/a11y/noAutofocus: the caller decides, as with a native button
      autoFocus={autoFocus}
      disabled={isDisabled ?? disabled}
      aria-label={ariaLabel ?? accessibilityLabel}
      aria-describedby={describedBy}
      aria-controls={controls}
      aria-disabled={isPending ? true : undefined}
      {...ariaFromState({ accessibilityState, 'aria-pressed': ariaPressed, 'aria-expanded': ariaExpanded, isPending })}
      data-testid={testID}
      onClick={isPending || !press ? undefined : () => press()}
      onFocus={onFocus && (() => onFocus())}
      onBlur={onBlur && (() => onBlur())}
      {...buttonStyle(variant, small, isPending)}
    >
      {renderLeadingIcon(leadingIcon)}
      {children}
    </button>
  );
}
