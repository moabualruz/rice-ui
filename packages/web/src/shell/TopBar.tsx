import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

import { Icon } from '../ui/Icon';
import { Kbd } from '../ui/kit';
import { bp } from '../ui/media.stylex';

// TopBar lays out the product's top bar: its brand, a breadcrumb, a search button that opens the command palette, and
// the product's own actions (theme, identity). The shell supplies the rail toggle before it. Nothing here names a product:
// the brand, the crumbs and the identity chip are slots, so the Whoami and scope couplings of Observe's bar stay in Observe.

const s = stylex.create({
  bar: { display: 'flex', alignItems: 'center', gap: t.sp5, flexGrow: 1, minWidth: 0 },
  brand: {
    display: 'flex',
    alignItems: 'center',
    gap: t.sp4,
    flexShrink: 0,
    maxWidth: '40%',
    overflow: 'hidden',
    color: t.fg,
    textDecorationLine: 'none',
    fontWeight: t.fwAnnounce,
  },
  crumbs: { display: { default: 'flex', [bp.narrow]: 'none' }, alignItems: 'center', gap: t.sp2, minWidth: 0, color: t.fg3, fontSize: t.fs1 },
  spacer: { marginInlineStart: 'auto' },
  actions: { display: 'flex', alignItems: 'center', gap: t.sp4, flexShrink: 1, minWidth: 0, flexGrow: { default: 0, [bp.narrow]: 1 } },
  search: {
    display: 'flex',
    alignItems: 'center',
    gap: t.sp4,
    width: { default: '300px', [bp.mid]: '200px', [bp.narrow]: 'auto' },
    flexGrow: { default: 0, [bp.narrow]: 1 },
    minWidth: 0,
    minHeight: '34px',
    paddingInlineStart: t.sp5,
    paddingInlineEnd: t.sp3,
    borderWidth: 0,
    borderRadius: t.rMd,
    backgroundColor: { default: t.surfaceSunk, [bp.hover]: { default: t.surfaceSunk, ':hover': t.surface2 } },
    boxShadow: { default: `inset 0 0 0 1px ${t.border}`, [bp.hover]: { default: `inset 0 0 0 1px ${t.border}`, ':hover': `inset 0 0 0 1px ${t.borderStrong}` } },
    color: { default: t.fg3, [bp.hover]: { default: t.fg3, ':hover': t.fg } },
    fontFamily: 'inherit',
    fontSize: 'inherit',
    cursor: 'pointer',
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: t.focus,
    transitionProperty: 'background-color, color, box-shadow',
    transitionDuration: t.durFast,
  },
  shortcut: { flexShrink: 0, display: 'inline-flex' },
  searchText: { flexGrow: 1, minWidth: 0, textAlign: 'start', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
});

export type TopBarProps = {
  brand: ReactNode;
  /** The scope or location trail; hidden below 900 px. */
  breadcrumb?: ReactNode;
  /** Names the breadcrumb landmark. */
  breadcrumbLabel?: string;
  /** The product's actions on the right: theme, identity. */
  children?: ReactNode;
};

export function TopBar({ brand, breadcrumb, breadcrumbLabel = 'Location', children }: TopBarProps) {
  return (
    <div {...stylex.props(s.bar)}>
      <span {...stylex.props(s.brand)}>{brand}</span>
      {breadcrumb ? (
        <nav aria-label={breadcrumbLabel} {...stylex.props(s.crumbs)}>
          {breadcrumb}
        </nav>
      ) : null}
      <span {...stylex.props(s.spacer)} />
      {children ? <span {...stylex.props(s.actions)}>{children}</span> : null}
    </div>
  );
}

export type SearchButtonProps = {
  /** The text on the button; it also names it. */
  label: string;
  /** The shortcut shown at the end ("⌘K", "Ctrl+K"); decorative, the button is named by its label. */
  shortcut?: string;
  onPress: () => void;
};

/** SearchButton looks like a search field and opens the command palette; it is a button, because the field is in the palette. */
export function SearchButton({ label, shortcut, onPress }: SearchButtonProps) {
  return (
    <button type="button" aria-haspopup="dialog" onClick={onPress} {...stylex.props(s.search)}>
      <Icon name="i-search" />
      <span {...stylex.props(s.searchText)}>{label}</span>
      {shortcut ? (
        <span {...stylex.props(s.shortcut)}>
          <Kbd>{shortcut}</Kbd>
        </span>
      ) : null}
    </button>
  );
}
