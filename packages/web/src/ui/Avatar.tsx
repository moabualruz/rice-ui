import { avatarInitials, avatarMetrics } from '@moabualruz/rice-ui-core';
import type { AvatarProps } from '@moabualruz/rice-ui-core/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';

import { Icon } from './Icon';

// Avatar draws up to two initials of a display name in a circle, or the person glyph when the name has no letter. With a
// label it is an image named by that label; without one it is decoration inside a named control. The native renderer
// (packages/native/src/Avatar.tsx) takes the same props and draws the same metrics.

// Avatar takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { AvatarProps } from '@moabualruz/rice-ui-core/contracts';

const s = stylex.create({
  root: (size: number) => ({
    boxSizing: 'border-box',
    inlineSize: size,
    blockSize: size,
    borderRadius: t.rPill,
    overflow: 'hidden',
    flexShrink: 0,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.surface2,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    color: t.fg,
  }),
  initials: (fontSize: number, lineHeight: number) => ({ fontSize, lineHeight: `${lineHeight}px`, fontWeight: t.fwEmph, whiteSpace: 'nowrap' }),
});

export function Avatar({ name, size = 40, label, testID = 'avatar' }: AvatarProps) {
  const px = Number.isFinite(size) && size > 0 ? size : 40;
  const initials = avatarInitials(name);
  const { fontSize, lineHeight, glyph } = avatarMetrics(px);
  return (
    <span {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} data-testid={testID} {...stylex.props(s.root(px))}>
      {initials ? (
        <span data-testid={`${testID}-initials`} {...stylex.props(s.initials(fontSize, lineHeight))}>
          {initials}
        </span>
      ) : (
        <Icon name="profile" size={glyph} />
      )}
    </span>
  );
}
