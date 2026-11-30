import { defaultIdentityProviderListLabels, type IdentityProviderListProps } from '@moabualruz/rice-ui-core/contracts';
import { formatMessage, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useId } from 'react';

import { Button, buttonStyle } from '../ui/Button';

// IdentityProviderList is the "or sign in with" list of the realm's identity providers (docs/auth.md). Each provider is
// named in text, never by a brand logo: a link to the theme's broker login URL, or a button that calls onSelect with the
// alias in an app (the app then starts the request with kc_idp_hint). It renders nothing for an empty list.

const s = stylex.create({
  section: { display: 'grid', gap: t.sp4, minWidth: 0 },
  heading: { margin: 0, fontSize: t.fs1, fontWeight: t.fwEmph, color: t.fg2 },
  list: { display: 'grid', gap: t.sp3, margin: 0, padding: 0, listStyleType: 'none' },
  item: { display: 'grid' },
  link: {
    justifyContent: 'center',
    textDecorationLine: 'none',
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: t.focus,
  },
});

export type { IdentityProviderItem, IdentityProviderListLabels, IdentityProviderListProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultIdentityProviderListLabels };

export function IdentityProviderList({ providers, onSelect, isDisabled, labels, testID }: IdentityProviderListProps) {
  const l = useLabels('identityProviders', labels);
  const headingId = useId();
  if (providers.length === 0) return null;
  const linkClass = [buttonStyle().className, stylex.props(s.link).className].filter(Boolean).join(' ');
  return (
    <section aria-labelledby={headingId} data-testid={testID} {...stylex.props(s.section)}>
      <h2 id={headingId} {...stylex.props(s.heading)}>
        {l.heading}
      </h2>
      <ul {...stylex.props(s.list)}>
        {providers.map((provider) => {
          const name = formatMessage(l.continueWith, { provider: provider.displayName });
          return (
            <li key={provider.alias} data-provider={provider.alias} {...stylex.props(s.item)}>
              {provider.href && !isDisabled ? (
                <a href={provider.href} aria-label={name} className={linkClass}>
                  {provider.displayName}
                </a>
              ) : (
                <Button aria-label={name} isDisabled={isDisabled} onPress={() => onSelect?.(provider.alias)}>
                  {provider.displayName}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
