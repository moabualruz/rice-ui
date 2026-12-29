import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { FocusScope } from 'react-aria/FocusScope';

import { Drawer } from '../overlays/Drawer';
import { Icon } from '../ui/Icon';
import { x } from '../ui/kit';
import { bp } from '../ui/media.stylex';
import { useMedia } from '../useMedia';

// AppShell is the frame every product UI composes (ticket rice-ui-v1/17), generalized from Observe's shell without its
// Whoami or shortId couplings: those, the router and the product's words arrive as props and slots.
//
//   skip link, then the header (the rail toggle, then the product's TopBar), the nav (Rail), the main region (the page), an
//   optional standing or overlay detail panel (aside) and an optional status line.
//
// What the shell does for accessibility, so each product does not:
// - landmarks: header, nav, main, aside (a modal Drawer below 1440 px), and a labelled status group;
// - a skip link, the first tab stop, that moves focus to main;
// - on navigation (when navigationKey changes) the document title is set, the page heading takes focus (PageHeading, or main
//   when the page has none) and a polite status announces the new title, so a screen reader user learns where they are;
// - below 900 px the rail is an overlay: closed it is inert, open it takes focus, Escape or the scrim closes it and focus
//   returns to the toggle;
// - logical properties only, so the layout mirrors in right-to-left locales; at 320 px nothing scrolls sideways.
//
// The router stays the product's: it passes navigationKey and pageTitle and renders the page as children.

const s = stylex.create({
  shell: {
    display: 'grid',
    gridTemplateColumns: { default: `${t.railW} minmax(0, 1fr)`, [bp.narrow]: 'minmax(0, 1fr)' },
    gridTemplateRows: `${t.topH} minmax(0, 1fr) auto`,
    minHeight: '100dvh',
    maxWidth: '100%',
    backgroundColor: t.bg,
    color: t.fg,
    overflowX: 'clip',
  },
  shellDetail: { gridTemplateColumns: { default: `${t.railW} minmax(0, 1fr) ${t.drawerW}`, [bp.narrow]: 'minmax(0, 1fr)' } },
  skip: {
    position: 'absolute',
    insetInlineStart: t.sp4,
    insetBlockStart: t.sp4,
    zIndex: 100,
    paddingBlock: t.sp3,
    paddingInline: t.sp6,
    borderRadius: t.rMd,
    backgroundColor: t.accent,
    color: t.accentFg,
    fontWeight: t.fwEmph,
    textDecorationLine: 'none',
    transform: { default: 'translateY(-200%)', ':focus-visible': 'none' },
    outlineStyle: 'none',
    boxShadow: { default: 'none', ':focus-visible': `0 0 0 3px ${t.focus}` },
  },
  header: {
    gridColumn: '1 / -1',
    gridRow: 1,
    display: 'flex',
    alignItems: 'center',
    gap: t.sp5,
    minWidth: 0,
    paddingInline: t.sp6,
    backgroundColor: t.surface,
    borderBlockEndWidth: '1px',
    borderBlockEndStyle: 'solid',
    borderBlockEndColor: t.border,
    position: { default: 'static', [bp.narrow]: 'sticky' },
    insetBlockStart: 0,
    zIndex: { default: 'auto', [bp.narrow]: 20 },
  },
  toggle: {
    display: { default: 'none', [bp.narrow]: 'inline-grid' },
    placeItems: 'center',
    width: '36px',
    height: '36px',
    flexShrink: 0,
    padding: 0,
    borderWidth: 0,
    borderRadius: t.rMd,
    backgroundColor: { default: t.surface, [bp.hover]: { default: t.surface, ':hover': t.surface2 } },
    boxShadow: { default: `inset 0 0 0 1px ${t.border}`, [bp.hover]: { default: `inset 0 0 0 1px ${t.border}`, ':hover': `inset 0 0 0 1px ${t.borderStrong}` } },
    color: t.fg,
    cursor: 'pointer',
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: t.focus,
    transitionProperty: 'background-color, box-shadow',
    transitionDuration: t.durFast,
  },
  rail: {
    gridColumn: 1,
    gridRow: '2 / 4',
    minWidth: 0,
    minHeight: 0,
    overflowY: 'auto',
    backgroundColor: t.bg,
    borderInlineEndWidth: '1px',
    borderInlineEndStyle: 'solid',
    borderInlineEndColor: t.border,
    position: { default: 'static', [bp.narrow]: 'fixed' },
    insetBlockStart: { default: 'auto', [bp.narrow]: t.topH },
    insetBlockEnd: { default: 'auto', [bp.narrow]: 0 },
    insetInlineStart: { default: 'auto', [bp.narrow]: 'calc(-1 * min(300px, 88vw) - 24px)' },
    width: { default: 'auto', [bp.narrow]: 'min(300px, 88vw)' },
    zIndex: { default: 'auto', [bp.narrow]: 31 },
    boxShadow: { default: 'none', [bp.narrow]: t.shadow3 },
    transitionProperty: 'inset-inline-start',
    transitionDuration: t.durBase,
    transitionTimingFunction: t.easeOut,
  },
  railOpen: { insetInlineStart: { default: 'auto', [bp.narrow]: 0 } },
  scrim: {
    position: 'fixed',
    inset: 0,
    zIndex: 30,
    borderWidth: 0,
    padding: 0,
    backgroundColor: t.scrim,
    display: { default: 'none', [bp.narrow]: 'block' },
  },
  main: {
    gridColumn: { default: 2, [bp.narrow]: 1 },
    gridRow: 2,
    minWidth: 0,
    minHeight: 0,
    overflow: 'auto',
    paddingInline: { default: t.sp8, [bp.narrow]: t.sp6 },
    paddingBlock: t.sp6,
    outlineStyle: 'none',
  },
  detail: {
    gridColumn: 3,
    gridRow: '2 / 4',
    minWidth: 0,
    minHeight: 0,
    overflow: 'auto',
    backgroundColor: t.bg,
    borderInlineStartWidth: '1px',
    borderInlineStartStyle: 'solid',
    borderInlineStartColor: t.border,
    padding: t.sp6,
  },
  status: { gridColumn: { default: 2, [bp.narrow]: 1 }, gridRow: 3, minWidth: 0 },
});

export type AppShellLabels = {
  skip: string;
  navigation: string;
  openNavigation: string;
  closeNavigation: string;
  detail: string;
  status: string;
  /** The polite announcement after a navigation. */
  navigated: (title: string) => string;
};
export const defaultShellLabels: AppShellLabels = {
  skip: 'Skip to content',
  navigation: 'Main navigation',
  openNavigation: 'Open navigation',
  closeNavigation: 'Close navigation',
  detail: 'Details',
  status: 'Status',
  navigated: (title) => `${title}`,
};

export type AppShellProps = {
  /** The product's name, used in the document title ("Frontier - Rice Observe"). */
  appName: string;
  /** The title of the page now showing; the shell announces it and sets the document title when navigationKey changes. */
  pageTitle: string;
  /** Changes on every navigation (the route). Defaults to pageTitle. The first value never moves focus. */
  navigationKey?: string;
  /** The product's top bar content: brand, breadcrumb, search button. The shell adds the rail toggle before it. */
  topBar: ReactNode;
  /** The navigation content (a RailNav or the product's own tree). */
  rail: ReactNode;
  statusLine?: ReactNode;
  children: ReactNode;
  /** The detail panel: a standing aside from 1440 px up, a modal drawer below. */
  detail?: ReactNode;
  detailTitle?: string;
  isDetailOpen?: boolean;
  onDetailOpenChange?: (open: boolean) => void;
  isRailOpen?: boolean;
  onRailOpenChange?: (open: boolean) => void;
  /** False leaves document.title to the product. */
  updateDocumentTitle?: boolean;
  labels?: Partial<AppShellLabels>;
};

export function AppShell({
  appName,
  pageTitle,
  navigationKey,
  topBar,
  rail,
  statusLine,
  children,
  detail,
  detailTitle,
  isDetailOpen,
  onDetailOpenChange,
  isRailOpen,
  onRailOpenChange,
  updateDocumentTitle = true,
  labels,
}: AppShellProps) {
  const l = { ...defaultShellLabels, ...labels };
  const narrow = useMedia('(max-width: 900px)');
  const wide = !useMedia('(max-width: 1439px)');
  const [ownRail, setOwnRail] = useState(false);
  const railOpen = isRailOpen ?? ownRail;
  const setRail = (open: boolean) => {
    setOwnRail(open);
    onRailOpenChange?.(open);
  };
  const [ownDetail, setOwnDetail] = useState(false);
  const detailOpen = isDetailOpen ?? ownDetail;
  const setDetail = (open: boolean) => {
    setOwnDetail(open);
    onDetailOpenChange?.(open);
  };

  const main = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const restoreToggle = useRef(false);
  const railRef = useRef<HTMLElement>(null);
  const key = navigationKey ?? pageTitle;
  const first = useRef(true);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    if (updateDocumentTitle) document.title = `${pageTitle} - ${appName}`;
  }, [pageTitle, appName, updateDocumentTitle]);

  // key is the trigger: a navigation. The first render is a load, not a navigation, so focus is left alone.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a new key is a navigation; the title is read when it fires
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setAnnouncement(l.navigated(pageTitle));
    if (narrow && railOpen) {
      restoreToggle.current = false;
      setRail(false);
    }
    const previousFocus = document.activeElement;
    const frame = requestAnimationFrame(() => {
      if (document.activeElement !== previousFocus && document.activeElement !== document.body) return;
      const target = main.current?.querySelector<HTMLElement>('[data-page-heading]') ?? main.current;
      target?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [key]);

  const overlay = narrow && railOpen;
  useEffect(() => {
    if (overlay) {
      restoreToggle.current = true;
      const nav = railRef.current;
      (nav?.querySelector<HTMLElement>('[tabindex="0"], a[href]:not([tabindex="-1"]), button:enabled') ?? nav)?.focus();
    } else if (restoreToggle.current) {
      restoreToggle.current = false;
      if (narrow) toggle.current?.focus();
    }
  }, [overlay, narrow]);

  const closeRail = () => setRail(false);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Escape dismisses the overlay from anywhere in the shell
    <div
      onKeyDown={(e) => {
        if (overlay && e.key === 'Escape' && !e.defaultPrevented) {
          e.stopPropagation();
          closeRail();
        }
      }}
      {...stylex.props(s.shell, detail !== undefined && wide && s.shellDetail)}
    >
      {/* biome-ignore lint/a11y/useValidAnchor: the click moves focus to main and keeps the URL hash for the product's router */}
      <a
        inert={overlay}
        href="#main"
        {...stylex.props(s.skip)}
        onClick={(e) => {
          e.preventDefault();
          main.current?.focus();
        }}
      >
        {l.skip}
      </a>
      <header inert={overlay} {...stylex.props(s.header)}>
        <button
          ref={toggle}
          type="button"
          aria-label={railOpen ? l.closeNavigation : l.openNavigation}
          aria-expanded={railOpen}
          aria-controls="rice-shell-rail"
          onClick={() => setRail(!railOpen)}
          {...stylex.props(s.toggle)}
        >
          <Icon name="i-menu" />
        </button>
        {topBar}
      </header>
      {overlay ? <button type="button" tabIndex={-1} aria-label={l.closeNavigation} onClick={closeRail} {...stylex.props(s.scrim)} /> : null}
      <FocusScope contain={overlay}>
        <nav
          ref={railRef}
          id="rice-shell-rail"
          aria-label={l.navigation}
          inert={narrow && !railOpen}
          tabIndex={overlay ? -1 : undefined}
          {...stylex.props(s.rail, railOpen && s.railOpen)}
        >
          {rail}
        </nav>
      </FocusScope>
      <main inert={overlay} ref={main} id="main" tabIndex={-1} {...stylex.props(s.main)}>
        {children}
      </main>
      {detail !== undefined && wide ? (
        <aside aria-label={detailTitle ?? l.detail} {...stylex.props(s.detail)}>
          {detail}
        </aside>
      ) : null}
      {detail !== undefined && !wide ? (
        <Drawer title={detailTitle ?? l.detail} isOpen={detailOpen} onOpenChange={setDetail}>
          {detail}
        </Drawer>
      ) : null}
      {statusLine ? (
        // biome-ignore lint/a11y/useSemanticElements: a group named Status, not a form fieldset
        <div inert={overlay} role="group" aria-label={l.status} {...stylex.props(s.status)}>
          {statusLine}
        </div>
      ) : null}
      <div role="status" aria-live="polite" {...stylex.props(x.sr)}>
        {announcement}
      </div>
    </div>
  );
}
