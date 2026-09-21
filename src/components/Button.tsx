import * as stylex from '@stylexjs/stylex';
import type { ButtonHTMLAttributes } from 'react';

import { color, space, radius, text, font, motion } from '../tokens/tokens.stylex';

// Base styles reference tokens only; no literal colors or px (DRY, ADR-0002).
const base = stylex.create({
  root: {
    fontFamily: font.sans,
    fontSize: text.bodySmSize,
    fontWeight: text.weightMedium,
    lineHeight: 1,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s2,
    borderRadius: radius.md,
    borderWidth: '1px',
    borderStyle: 'solid',
    cursor: 'pointer',
    transitionProperty: 'background-color, border-color, color',
    transitionDuration: motion.durationFast,
    transitionTimingFunction: motion.easeStandard,
  },
});

// Variants replace class-variance-authority with a plain key-lookup on a stylex.create map.
const variant = stylex.create({
  primary: { backgroundColor: color.accent, color: color.surface, borderColor: color.accent },
  secondary: { backgroundColor: color.surface, color: color.fg, borderColor: color.line },
  ghost: { backgroundColor: 'transparent', color: color.fg, borderColor: 'transparent' },
});

const size = stylex.create({
  sm: { paddingBlock: space.s1, paddingInline: space.s3 },
  md: { paddingBlock: space.s2, paddingInline: space.s4 },
});

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof variant;
  size?: keyof typeof size;
};

export function Button({ variant: v = 'primary', size: s = 'md', ...rest }: ButtonProps) {
  return <button {...rest} {...stylex.props(base.root, variant[v], size[s])} />;
}
