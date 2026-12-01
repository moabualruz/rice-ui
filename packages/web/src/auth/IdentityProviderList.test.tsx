import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { I18nProvider } from '../i18n';
import { a11yViolations } from '../test/axe';
import { IdentityProviderList } from './IdentityProviderList';

test('providers with an href are links named in text; without one they call onSelect with the alias', async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  render(
    <IdentityProviderList
      providers={[
        { alias: 'google', displayName: 'Google', href: '/broker/google/login' },
        { alias: 'corp', displayName: 'Corporate' },
      ]}
      onSelect={onSelect}
      testID="idps"
    />,
  );
  expect(screen.getByRole('region', { name: 'Or sign in with' })).toHaveAttribute('data-testid', 'idps');
  expect(screen.getByRole('link', { name: 'Sign in with Google' })).toHaveAttribute('href', '/broker/google/login');
  expect(screen.getByRole('link', { name: 'Sign in with Google' })).toHaveTextContent('Google');
  await user.click(screen.getByRole('button', { name: 'Sign in with Corporate' }));
  expect(onSelect).toHaveBeenCalledWith('corp');
  expect(document.querySelector('img, svg')).toBeNull();
  expect(await a11yViolations()).toEqual([]);
});

test('an empty list renders nothing and a disabled list offers no live link', () => {
  const { container, rerender } = render(<IdentityProviderList providers={[]} />);
  expect(container).toBeEmptyDOMElement();
  rerender(<IdentityProviderList providers={[{ alias: 'g', displayName: 'Google', href: '/g' }]} isDisabled />);
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeDisabled();
});

test('the words come from the Arabic catalog, labels win, and the list mirrors', () => {
  render(
    <I18nProvider locale="ar" messages={{ 'identityProviders.heading': 'أو سجل الدخول باستخدام' }}>
      <IdentityProviderList providers={[{ alias: 'g', displayName: 'Google', href: '/g' }]} labels={{ continueWith: 'الدخول عبر {provider}' }} />
    </I18nProvider>,
  );
  expect(screen.getByRole('heading', { name: 'أو سجل الدخول باستخدام' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'الدخول عبر Google' })).toBeInTheDocument();
  expect(screen.getByRole('region').closest('[dir]')).toHaveAttribute('dir', 'rtl');
});
