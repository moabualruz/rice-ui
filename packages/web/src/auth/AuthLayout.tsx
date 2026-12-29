import { type AuthLayoutProps, defaultAuthLayoutLabels } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useEffect, useRef } from 'react';

import { Notice } from '../overlays/Notice';
import { PageHeading } from '../page/Page';
import { v } from '../viewers/parts';
import { AuthActionView, toneOf } from './shared';

// AuthLayout is the frame of every authentication screen (docs/auth.md): a main landmark with the realm name, the page
// heading (focused on mount, the AppShell focus target), the page message as a live region (an alert for an error, a
// status otherwise), the attempted username with its restart action, the header slot (the LocaleSwitcher), the content
// and the footer slot. Every string is rendered as text.

const s = stylex.create({
  main: {
    display: 'grid',
    gap: t.sp6,
    inlineSize: '100%',
    maxInlineSize: '30rem',
    marginInline: 'auto',
    paddingBlock: t.sp7,
    paddingInline: t.sp5,
    boxSizing: 'border-box',
    color: t.fg,
    minWidth: 0,
  },
  header: { display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: t.sp4 },
  titleBlock: { display: 'grid', gap: t.sp2, minWidth: 0 },
  realm: { margin: 0, fontSize: t.fs1, letterSpacing: t.trackCaps, textTransform: 'uppercase', fontWeight: t.fwEmph, color: t.fg3, overflowWrap: 'anywhere' },
  username: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: t.sp4, overflowWrap: 'anywhere', color: t.fg2 },
  footer: { display: 'grid', gap: t.sp4, paddingBlockStart: t.sp5, borderBlockStartWidth: '1px', borderBlockStartStyle: 'solid', borderBlockStartColor: t.border, color: t.fg2 },
});

export type { AuthLayoutLabels, AuthLayoutProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultAuthLayoutLabels };

export function AuthLayout({ title, realmName, message, attemptedUsername, header, children, footer, labels, testID }: AuthLayoutProps) {
  const l = useLabels('authLayout', labels);
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    root.current?.querySelector<HTMLElement>('[data-page-heading]')?.focus();
  }, []);
  return (
    <main ref={root} data-testid={testID} {...stylex.props(s.main)}>
      {header ? <div {...stylex.props(s.header)}>{header}</div> : null}
      <div {...stylex.props(s.titleBlock)}>
        {realmName ? <p {...stylex.props(s.realm)}>{realmName}</p> : null}
        <PageHeading>{title}</PageHeading>
      </div>
      {attemptedUsername ? (
        <div {...stylex.props(s.username)}>
          <span>{formatMessage(l.signingInAs, { username: attemptedUsername.username })}</span>
          <AuthActionView action={{ variant: 'link', ...attemptedUsername.restart }} />
        </div>
      ) : null}
      <div role={message?.tone === 'error' ? 'alert' : 'status'} {...stylex.props(!message && v.srOnly)}>
        {message ? <Notice title={message.text} tone={toneOf(message.tone)} live={false} /> : null}
      </div>
      {children}
      {footer ? <div {...stylex.props(s.footer)}>{footer}</div> : null}
    </main>
  );
}
