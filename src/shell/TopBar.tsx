import * as stylex from '@stylexjs/stylex';

import { t } from '../tokens/tokens.stylex';
import { bp } from '../ui/media.stylex';
import { THEMES, type ThemePref, type Theme } from '../lib/theme';
import { Icon } from '../ui/Icon';
import { IconButton, Who, x } from '../ui/kit';
import type { Whoami } from '../lib/api';

// TopBar is the design's .top: the rail toggle (900px and under), the wordmark, the scope breadcrumb
// (a button per level, each re-scoping), the search field that opens the palette, the theme select and
// the sun/moon mode toggle. Under 900px the crumbs and theme select hide; under 600px every field does.

const s = stylex.create({
  top: {
    gridColumn: '1 / -1',
    display: 'flex',
    alignItems: 'center',
    gap: t.sp5,
    paddingBlock: 0,
    paddingInline: t.sp6,
    backgroundColor: t.surface,
    position: { default: 'static', [bp.narrow]: 'sticky' },
    top: 0,
    zIndex: { default: 'auto', [bp.narrow]: 20 },
    minWidth: 0,
  },
  railToggle: { display: { default: 'none', [bp.narrow]: 'inline-grid' } },
  mark: {
    display: 'flex',
    alignItems: 'center',
    gap: t.sp4,
    flexShrink: 0,
    color: t.fg,
    textDecoration: 'none',
    borderRadius: t.rSm,
  },
  markSvg: { color: t.accent },
  word: { fontFamily: t.fontDisplay, fontSize: '15px', lineHeight: 1, fontWeight: t.fwAnnounce, letterSpacing: t.trackDisplay },
  crumbs: {
    display: { default: 'flex', [bp.narrow]: 'none' },
    alignItems: 'center',
    gap: t.sp2,
    minWidth: 0,
    marginInlineStart: t.sp5,
    color: t.fg3,
    fontSize: t.fs1,
  },
  crumb: {
    borderWidth: 0,
    backgroundColor: { default: 'transparent', [bp.hover]: { default: 'transparent', ':hover': t.surface2 } },
    paddingBlock: t.sp2,
    paddingInline: t.sp3,
    borderRadius: t.rSm,
    color: { default: t.fg2, [bp.hover]: { default: t.fg2, ':hover': t.fg } },
    whiteSpace: 'nowrap',
    fontFamily: 'inherit',
    fontSize: 'inherit',
    cursor: 'pointer',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    maxWidth: '22ch',
  },
  crumbOn: { color: t.fg, fontWeight: t.fwEmph },
  cmdk: {
    marginInlineStart: 'auto',
    display: 'flex',
    alignItems: 'center',
    gap: t.sp4,
    width: { default: '300px', [bp.mid]: '200px', [bp.narrow]: 'auto' },
    flexGrow: { default: 0, [bp.narrow]: 1 },
    minWidth: 0,
    height: '34px',
    paddingBlock: 0,
    paddingInlineStart: t.sp5,
    paddingInlineEnd: t.sp3,
    borderWidth: 0,
    borderRadius: t.rMd,
    backgroundColor: t.surfaceSunk,
    boxShadow: { default: `inset 0 0 0 1px ${t.border}`, [bp.hover]: { default: `inset 0 0 0 1px ${t.border}`, ':hover': `inset 0 0 0 1px ${t.borderStrong}` } },
    color: { default: t.fg3, [bp.hover]: { default: t.fg3, ':hover': t.fg2 } },
    fontFamily: 'inherit',
    fontSize: 'inherit',
    cursor: 'pointer',
  },
  cmdkText: { flexGrow: 1, textAlign: 'start', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  field: { display: { default: 'flex', [bp.narrow]: 'none' }, alignItems: 'center' },
  // The identity chip: the avatar alone on narrow screens. Fixed width, so the bar does not shift with
  // the length of the caller's name.
  me: {
    display: 'flex',
    alignItems: 'center',
    width: { default: '160px', [bp.narrow]: '36px' },
    height: '34px',
    paddingInline: t.sp3,
    borderWidth: 0,
    borderRadius: t.rMd,
    backgroundColor: { default: 'transparent', [bp.hover]: { default: 'transparent', ':hover': t.surface2 } },
    cursor: 'pointer',
    overflow: 'hidden',
    flexShrink: 0,
  },
});

export type Crumb = { id: string; title: string };

export function TopBar({
  crumbs,
  onScope,
  onSearch,
  pref,
  onPref,
  railOpen,
  onRail,
  onHome,
  me,
  onMe,
}: {
  crumbs: Crumb[];
  onScope: (id: string) => void;
  onSearch: () => void;
  pref: ThemePref;
  onPref: (p: ThemePref) => void;
  railOpen: boolean;
  onRail: () => void;
  onHome: () => void;
  // me is the caller (GET /api/whoami), shown as an avatar that opens Access.
  me?: Whoami | null;
  onMe?: () => void;
}) {
  return (
    <header {...stylex.props(s.top)}>
      <IconButton icon="i-menu" label="Open navigation" aria-expanded={railOpen} aria-controls="rail" onClick={onRail} xstyle={s.railToggle} />
      <a
        href="#/frontier"
        {...stylex.props(s.mark)}
        onClick={(e) => {
          e.preventDefault();
          onHome();
        }}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" {...stylex.props(s.markSvg)}>
          <circle cx="9" cy="9" r="7.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="9" cy="9" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="9" cy="9" r="1" fill="currentColor" />
        </svg>
        <b {...stylex.props(s.word)}>rice-observe</b>
      </a>
      <nav aria-label="Active scope" {...stylex.props(s.crumbs)}>
        {crumbs.map((c, i) => (
          <span key={c.id || '*'} style={{ display: 'contents' }}>
            {i > 0 && <span aria-hidden="true">/</span>}
            <button
              type="button"
              aria-current={i === crumbs.length - 1 ? 'location' : undefined}
              onClick={() => onScope(c.id)}
              {...stylex.props(s.crumb, i === crumbs.length - 1 && s.crumbOn)}
            >
              {c.title}
            </button>
          </span>
        ))}
      </nav>
      <button type="button" {...stylex.props(s.cmdk)} onClick={onSearch}>
        <Icon name="i-search" />
        <span {...stylex.props(s.cmdkText)}>Search items, repos, people</span>
        <kbd>/</kbd>
      </button>
      <label {...stylex.props(s.field)}>
        <span {...stylex.props(x.sr)}>Theme</span>
        <select value={pref.theme} onChange={(e) => onPref({ ...pref, theme: e.target.value as Theme })} {...stylex.props(x.select)}>
          {THEMES.map((th) => (
            <option key={th} value={th}>
              {th[0].toUpperCase() + th.slice(1)}
            </option>
          ))}
        </select>
      </label>
      <IconButton
        icon={pref.mode === 'dark' ? 'i-sun' : 'i-moon'}
        label="Toggle light or dark mode"
        aria-pressed={pref.mode === 'light'}
        onClick={() => onPref({ ...pref, mode: pref.mode === 'dark' ? 'light' : 'dark' })}
      />
      {me && (
        <button
          type="button"
          onClick={onMe}
          aria-label={me.person ? `Signed in as ${me.title || me.person}` : 'Not signed in'}
          title={me.person ? `Signed in as ${me.title || me.person} (${me.via})` : me.signIn || 'Not signed in'}
          {...stylex.props(s.me)}
        >
          <Who name={me.person ? me.title || me.person : undefined} />
        </button>
      )}
    </header>
  );
}
