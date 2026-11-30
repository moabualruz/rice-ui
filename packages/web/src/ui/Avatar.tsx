import { initials } from '@moabualruz/rice-ui-core';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

// Avatar shows a person or team as a round picture, named by `name` (the image alt). With no picture, or when it fails
// to load, it shows the initials of the name in an element with role img and the name as its label, so both forms are
// announced the same way.

const s = stylex.create({
  root: {
    display: 'inline-grid',
    placeItems: 'center',
    flexShrink: 0,
    overflow: 'hidden',
    borderRadius: t.rPill,
    backgroundColor: t.surface2,
    color: t.fg2,
    fontWeight: t.fwEmph,
    boxShadow: `inset 0 0 0 1px ${t.border}`,
    userSelect: 'none',
  },
  sm: { inlineSize: '24px', blockSize: '24px', fontSize: t.fs0 },
  md: { inlineSize: '32px', blockSize: '32px', fontSize: t.fs1 },
  lg: { inlineSize: '40px', blockSize: '40px', fontSize: t.fs2 },
  image: { inlineSize: '100%', blockSize: '100%', objectFit: 'cover' },
});

export type AvatarProps = {
  /** The person or team; it is the accessible name and the source of the initials. */
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg';
};

export function Avatar({ name, src, size = 'md' }: AvatarProps) {
  // The failed source is remembered, so a new src tries again without an effect.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (src && failedSrc !== src) {
    return (
      <span {...stylex.props(s.root, s[size])}>
        <img src={src} alt={name} onError={() => setFailedSrc(src)} {...stylex.props(s.image)} />
      </span>
    );
  }
  // With no name there is nothing to say: the avatar is decorative and hidden from assistive technology.
  if (!name.trim()) return <span aria-hidden="true" {...stylex.props(s.root, s[size])} />;
  return (
    <span role="img" aria-label={name} {...stylex.props(s.root, s[size])}>
      <span aria-hidden="true">{initials(name)}</span>
    </span>
  );
}
