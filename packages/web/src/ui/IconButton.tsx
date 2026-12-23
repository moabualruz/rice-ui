import type { IconButtonProps } from '@moabualruz/rice-ui-core/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';

import { IconGlyph } from './Icon';
import { bp } from './media.stylex';

// IconButton is .icon-btn: an 18px glyph in a square target sized by the density tokens (controlMd: 44px comfortable,
// 34px compact, never below targetMin), named by its required label. A plain <button> with static StyleX, so it stays
// strict-CSP safe. The native renderer (packages/native/src/IconButton.tsx) takes the same props.

// IconButton takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { IconButtonProps } from '@moabualruz/rice-ui-core/contracts';

const s = stylex.create({
  button: {
    display: 'inline-grid',
    placeItems: 'center',
    inlineSize: t.controlMd,
    blockSize: t.controlMd,
    minInlineSize: t.targetMin,
    minBlockSize: t.targetMin,
    // The target keeps its size in a crowded flex row (the phone top bar), where it would shrink to its icon.
    flexShrink: 0,
    padding: 0,
    borderWidth: 0,
    borderRadius: t.rAction,
    backgroundColor: { default: t.surface, [bp.hover]: { default: t.surface, ':hover': t.surface2 } },
    color: { default: t.fg, [bp.hover]: { default: t.fg, ':hover': t.accentText } },
    boxShadow: {
      default: `inset 0 0 0 1px ${t.border}`,
      [bp.hover]: { default: `inset 0 0 0 1px ${t.border}`, ':hover': `inset 0 0 0 1px ${t.borderStrong}` },
    },
    cursor: 'pointer',
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: t.focus,
    transform: { default: null, ':active': 'scale(0.97)' },
    transitionProperty: 'transform, background-color, box-shadow, color',
    transitionDuration: t.durFast,
    transitionTimingFunction: t.easeOut,
  },
  pressed: { backgroundColor: t.accentSoft, color: t.fg },
  disabled: { opacity: 0.55, cursor: 'not-allowed', transform: 'none' },
});

export function IconButton({ icon, label, onPress, onClick, isDisabled, disabled, isPressed: pressed, isExpanded, tone, testID, ...aria }: IconButtonProps) {
  const isPressed = pressed ?? aria['aria-pressed'];
  const off = !!(isDisabled ?? disabled);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={isPressed}
      aria-expanded={isExpanded ?? aria['aria-expanded']}
      aria-controls={aria['aria-controls']}
      disabled={off}
      data-testid={testID}
      onClick={() => (onPress ?? onClick)?.()}
      {...stylex.props(s.button, isPressed && s.pressed, off && s.disabled)}
    >
      <IconGlyph name={icon} size={18} tone={tone} />
    </button>
  );
}
