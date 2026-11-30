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
