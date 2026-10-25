import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components';

// ActionButton is the accessible Button: React Aria Components supplies the behavior (press and keyboard
// activation across mouse, touch and keyboard, focus-visible, disabled and pending semantics) and StyleX
// the look, on the same tokens as the kit Button. State comes from RAC render props, not :hover/:active,
// so touch never sticks a hover state and a keyboard press looks like a pointer press.

const s = stylex.create({
  base: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.sp4,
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
    backgroundColor: t.surface2,
    color: t.fg,
    boxShadow: `inset 0 0 0 1px ${t.borderStrong}`,
    cursor: 'pointer',
    outlineStyle: 'none',
    transitionProperty: 'transform, background-color',
    transitionDuration: t.durFast,
    transitionTimingFunction: t.easeOut,
  },
  hovered: { backgroundColor: t.surface },
  pressed: { transform: 'scale(0.97)' },
  focused: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '2px', outlineColor: t.focus },
  disabled: { opacity: 0.55, cursor: 'not-allowed' },
  pending: { cursor: 'progress' },
  primary: { backgroundColor: t.accent, color: t.accentFg, boxShadow: 'none' },
  primaryHovered: { backgroundColor: t.accentText },
  ghost: { backgroundColor: 'transparent', color: t.fg2, boxShadow: 'none' },
  ghostHovered: { backgroundColor: t.surface2, color: t.fg },
  danger: { color: t.danger, boxShadow: `inset 0 0 0 1px ${t.danger}` },
  small: { minHeight: '28px', paddingInline: t.sp5, fontSize: t.fs1 },
});

export type ActionButtonProps = Omit<AriaButtonProps, 'className' | 'style'> & {
  variant?: 'default' | 'primary' | 'ghost' | 'danger';
  small?: boolean;
};

export function ActionButton({ variant = 'default', small, ...rest }: ActionButtonProps) {
  return (
    <AriaButton
      {...rest}
      className={({ isHovered, isPressed, isFocusVisible, isDisabled, isPending }) =>
        stylex.props(
          s.base,
          variant === 'primary' && s.primary,
          variant === 'ghost' && s.ghost,
          variant === 'danger' && s.danger,
          small && s.small,
          isHovered && (variant === 'primary' ? s.primaryHovered : variant === 'ghost' ? s.ghostHovered : s.hovered),
          isPressed && s.pressed,
          isFocusVisible && s.focused,
          isDisabled && !isPending && s.disabled,
          isPending && s.pending,
        ).className ?? ''
      }
    />
  );
}
