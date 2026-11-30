import type { ReactNode } from 'react';

// The page layout contracts: PageHeading, PageText, PageSection and PageStatus, each one props type that the web
// (packages/web/src/page/Page.tsx) and native (packages/native/src/page/Page.tsx) renderers take (docs/STANDARD.md).
// Headings keep a real heading level on both platforms (h1 to h3 on the web, the header role on native), so a screen
// reader can move by heading.

export type PageHeadingProps = {
  children: ReactNode;
  /** Heading level: 1 the page title, 2 a section, 3 a group. Default 1. */
  level?: 1 | 2 | 3;
};

export type PageTextProps = {
  children: ReactNode;
  /** `body` for content, `support` for secondary text (hints, metadata). Default `body`. */
  variant?: 'body' | 'support';
  testID?: string;
};

export type PageSectionProps = {
  children: ReactNode;
  /** Caps the width at the readable measure and centers the section (web; native ignores it, a phone is narrower). */
  readable?: boolean;
  /** Accessible name; a named section is a landmark (web `section` with a name, native a labelled group). */
  label?: string;
  testID?: string;
};

export type PageStatusLabels = { name: string };
export const defaultPageStatusLabels: PageStatusLabels = { name: 'Status' };

export type PageStatusProps = {
  /** Static secondary status of the page (last saved, data source); not an announcement. */
  children: ReactNode;
  labels?: Partial<PageStatusLabels>;
  testID?: string;
};

export type PageView = {
  id: string;
  label: string;
  testID?: string;
};

export type PageNavigationProps = {
  /** Accessible name of the view toolbar (web nav and toolbar, native toolbar). */
  label: string;
  /** The selected view id. */
  value: string;
  views: ReadonlyArray<PageView>;
  /**
   * Called with the picked view. PageNavigation only selects: the caller keeps the one visible content owner, so there
   * are no tab panels (use Tabs when the component should own the panels).
   */
  onChange: (id: string) => void;
  /** Focus the selected view on mount, to restore focus after a view change replaced the toolbar's owner. */
  focusOnMount?: boolean;
};

export type ScrollRegionProps = {
  /** Accessible name of the region. */
  label: string;
  /** The height cap in px; past it the region scrolls. */
  maxHeight: number;
  /** The element on the web: section (default), article or div. Native uses a view either way. */
  element?: 'section' | 'article' | 'div';
  /** A floating list or radio group keeps its role on the outer box; the rows scroll inside it. */
  role?: 'listbox' | 'radiogroup';
  children: ReactNode;
  testID?: string;
};

export type PageDiagnosticsProps = {
  /** The name of the diagnostics section, also shown as its support text heading. */
  label: string;
  /** Fixture or debug controls; they render in the compact density whatever the page density is. */
  children: ReactNode;
  testID?: string;
};
