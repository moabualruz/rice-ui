import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

import { Kbd } from '../ui/kit';
import { bp } from '../ui/media.stylex';

// StatusLine is the footer strip of the shell (Observe's terminal theme footer, generalized): a mode chip, the product's
// own readout, and the keys that work here. Hidden below 900 px, where the page scrolls as a whole. The readout is plain
// content; it is not a live region, so the line never talks over the page (put a status where the page needs one). A readout that is
// too long folds; nothing is cut, also not with the text spacing a reader sets (WCAG 1.4.12).

const s = stylex.create({
  bar: {
    display: { default: 'flex', [bp.narrow]: 'none' },
    alignItems: 'center',
    gap: t.sp5,
    minHeight: '26px',
    paddingInline: t.sp6,
    backgroundColor: t.surface2,
    color: t.fg3,
    fontFamily: t.fontMono,
    fontSize: t.fs0,
  },
  mode: {
    whiteSpace: 'nowrap',
    paddingBlock: '2px',
    paddingInline: t.sp3,
    borderRadius: t.rXs,
    backgroundColor: t.accent,
    color: t.accentFg,
    fontWeight: 700,
    letterSpacing: '0.08em',
  },
  readout: { minWidth: 0, overflowWrap: 'anywhere' },
  keys: { display: { default: 'flex', [bp.mid]: 'none' }, flexShrink: 0, gap: t.sp5, marginInlineStart: 'auto' },
  key: { display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' },
  em: { fontStyle: 'normal', color: t.fg2 },
});

export type StatusLineProps = {
  /** The mode chip ("NORMAL", "FRONTIER"). */
  mode?: string;
  children?: ReactNode;
  /** The keys that work here: [["↑", "↓"], "move"]. */
  hints?: [string[], string][];
};

export function StatusLine({ mode, children, hints = [] }: StatusLineProps) {
  return (
    <div {...stylex.props(s.bar)}>
      {mode ? <span {...stylex.props(s.mode)}>{mode}</span> : null}
      <span {...stylex.props(s.readout)}>{children}</span>
      <span {...stylex.props(s.keys)}>
        {hints.map(([keys, what]) => (
          <span key={what} {...stylex.props(s.key)}>
            {keys.map((k) => (
              <Kbd key={k}>{k}</Kbd>
            ))}
            <em {...stylex.props(s.em)}>{what}</em>
          </span>
        ))}
      </span>
    </div>
  );
}
