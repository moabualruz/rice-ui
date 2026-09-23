import * as stylex from '@stylexjs/stylex';

import { t } from '../tokens/tokens.stylex';
import { bp } from '../ui/media.stylex';
import { Kbd } from '../ui/kit';
import { shortId } from '../lib/status';

// StatusLine is the terminal theme's footer (docs/design/mocks/terminal: "FOOTER STATUS BAR"): the
// mode, the frontier's ready and blocked counts and the selection, then the keys that work here. Only
// the terminal theme shows it; the page-scrolling small layout leaves it out.
const s = stylex.create({
  bar: {
    gridColumn: '1 / -1',
    display: { default: 'flex', [bp.narrow]: 'none' },
    alignItems: 'center',
    gap: t.sp5,
    height: '26px',
    paddingInline: t.sp6,
    backgroundColor: t.surface2,
    color: t.fg3,
    fontFamily: t.fontMono,
    fontSize: '11px',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
  },
  mode: {
    paddingBlock: '2px',
    paddingInline: t.sp3,
    borderRadius: t.rXs,
    backgroundColor: t.accent,
    color: t.accentFg,
    fontSize: '10px',
    fontWeight: 700,
    letterSpacing: '0.08em',
  },
  b: { color: t.fg2, fontWeight: 600 },
  sp: { flexGrow: 1 },
  keys: { display: { default: 'flex', [bp.mid]: 'none' }, gap: t.sp5 },
  key: { display: 'inline-flex', alignItems: 'center', gap: '5px' },
  em: { fontStyle: 'normal', color: t.fg2 },
});

const KEYS: [string[], string][] = [
  [['↑', '↓'], 'move'],
  [['↵'], 'open'],
  [['g'], 'grab'],
  [['/'], 'search'],
  [['esc'], 'close'],
];

export function StatusLine({ mode, ready, blocked, selected }: { mode: string; ready?: number; blocked?: number; selected?: string }) {
  const n = (v?: number) => <b {...stylex.props(s.b)}>{v ?? '-'}</b>;
  return (
    <div role="status" aria-label="Status line" {...stylex.props(s.bar)}>
      <span {...stylex.props(s.mode)}>{mode}</span>
      <span>
        frontier {n(ready)} ready · {n(blocked)} blocked
        {selected && (
          <>
            {' '}
            · sel <b {...stylex.props(s.b)}>{shortId(selected)}</b>
          </>
        )}
      </span>
      <span {...stylex.props(s.sp)} />
      <span {...stylex.props(s.keys)}>
        {KEYS.map(([keys, what]) => (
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
