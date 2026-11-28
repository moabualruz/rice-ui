import { defaultPageStatusLabels, type PageHeadingProps, type PageSectionProps, type PageStatusProps, type PageTextProps } from '@moabualruz/rice-ui-core/contracts';
import { useLabels } from '@moabualruz/rice-ui-core/i18n';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';

// Page layout roles shared with native (packages/native/src/page/Page.tsx): a heading with a real level, body and
// support text, a section that may cap its width at the readable measure, and a static page status. Logical properties
// only, so the layout mirrors in right-to-left.
//
// PageHeading level 1 is the page title: AppShell moves focus to it after a navigation (data-page-heading, tabIndex -1).

// The page roles take the shared contracts from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { PageHeadingProps, PageSectionProps, PageStatusLabels, PageStatusProps, PageTextProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultPageStatusLabels };

const s = stylex.create({
  heading: {
    margin: 0,
    color: t.fg,
    fontFamily: t.fontDisplay,
    lineHeight: t.lhTight,
    fontWeight: t.fwAnnounce,
    letterSpacing: t.trackDisplay,
    overflowWrap: 'anywhere',
    outlineStyle: 'none',
  },
  h1: { fontSize: t.fs5 },
  h2: { fontSize: t.fs4 },
  h3: { fontSize: t.fs3 },
  body: { margin: 0, color: t.fg, fontSize: t.fs2, lineHeight: t.lhBody, overflowWrap: 'anywhere' },
  support: { margin: 0, color: t.fg2, fontSize: t.fs1, lineHeight: t.lhBody, overflowWrap: 'anywhere' },
  section: { display: 'flex', flexDirection: 'column', gap: t.sp5, minWidth: 0 },
  readable: { inlineSize: '100%', maxInlineSize: t.measure, marginInline: 'auto' },
  status: { display: 'flex', flexDirection: 'column', minWidth: 0, paddingBlock: t.sp3 },
});

export function PageHeading({ children, level = 1 }: PageHeadingProps) {
  if (level === 2) return <h2 {...stylex.props(s.heading, s.h2)}>{children}</h2>;
  if (level === 3) return <h3 {...stylex.props(s.heading, s.h3)}>{children}</h3>;
  return (
    <h1 data-page-heading="" tabIndex={-1} {...stylex.props(s.heading, s.h1)}>
      {children}
    </h1>
  );
}

export function PageText({ children, variant = 'body', testID }: PageTextProps) {
  return (
    <p data-testid={testID} {...stylex.props(variant === 'support' ? s.support : s.body)}>
      {children}
    </p>
  );
}

export function PageSection({ children, readable, label, testID }: PageSectionProps) {
  const style = stylex.props(s.section, readable && s.readable);
  return label ? (
    <section aria-label={label} data-testid={testID} {...style}>
      {children}
    </section>
  ) : (
    <div data-testid={testID} {...style}>
      {children}
    </div>
  );
}

export function PageStatus({ children, labels, testID }: PageStatusProps) {
  const l = useLabels('pageStatus', labels);
  return (
    <aside aria-label={l.name} data-testid={testID} {...stylex.props(s.status)}>
      <PageText variant="support">{children}</PageText>
    </aside>
  );
}
