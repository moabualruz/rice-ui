import { avatarDiameter, avatarInitials, avatarMetrics } from '@moabualruz/rice-ui-core';
import type { AvatarProps } from '@moabualruz/rice-ui-core/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

import { Icon } from './Icon';

// Avatar draws a picture or up to two initials, falling back to the person glyph. Web and native use the same sizing.

// Avatar takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { AvatarProps } from '@moabualruz/rice-ui-core/contracts';

const s = stylex.create({
  image: { inlineSize: '100%', blockSize: '100%', objectFit: 'cover' },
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
    backgroundColor: t.avatarBg,
    borderWidth: t.avatarBorderWidth,
    borderStyle: 'solid',
    borderColor: t.borderStrong,
    color: t.fg,
  }),
  initials: (fontSize: number, lineHeight: number) => ({ fontSize, lineHeight: `${lineHeight}px`, fontFamily: t.avatarFont, fontWeight: t.avatarFw, whiteSpace: 'nowrap' }),
});

export function Avatar({ name, src, size, label = name?.trim(), testID = 'avatar' }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const px = avatarDiameter(size);
  if (src && failedSrc !== src) {
    return (
      <span data-testid={testID} {...stylex.props(s.root(px))}>
        <img src={src} alt={label ?? ''} onError={() => setFailedSrc(src)} {...stylex.props(s.image)} />
      </span>
    );
  }
  const initials = avatarInitials(name);
  const { fontSize, lineHeight, glyph } = avatarMetrics(px);
  return (
    <span {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} data-testid={testID} {...stylex.props(s.root(px))}>
      {initials ? (
        <span data-testid={`${testID}-initials`} {...stylex.props(s.initials(fontSize, lineHeight))}>
          {initials}
        </span>
      ) : (
        <Icon name="profile" size={glyph} tone="fg" />
      )}
    </span>
  );
}
