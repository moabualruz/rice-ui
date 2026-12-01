import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { I18nProvider } from '../i18n';
import { capturePosts, entries } from '../test/authPost';
import { a11yViolations } from '../test/axe';
import { AuthenticatorList } from './AuthenticatorList';

const record = capturePosts();
const options = [
  { id: 'e1', title: 'Authenticator application', description: 'Enter a code.' },
  { id: 'e2', title: 'Security key' },
];

test('with a formAction each method is a submit named authenticationExecution; after a post the list is busy', async () => {
  const user = userEvent.setup();
  render(<AuthenticatorList options={options} formAction="/authenticate" hiddenFields={{ tab_id: 't' }} />);
  expect(screen.getByRole('region', { name: 'Choose how to sign in' })).toBeInTheDocument();
  const key = screen.getByRole('button', { name: 'Security key' });
  expect(key).toHaveAttribute('type', 'submit');
  expect(key).toHaveAttribute('name', 'authenticationExecution');
  await user.click(key);
  expect(record.posts).toHaveLength(1);
  expect(entries(record.posts[0], 'authenticationExecution')).toEqual(['e2']);
  expect(entries(record.posts[0], 'tab_id')).toEqual(['t']);
  expect(key).toHaveAttribute('aria-busy', 'true');
  expect(screen.getByRole('button', { name: /Authenticator application/ })).toHaveAttribute('aria-disabled', 'true');
  await user.click(screen.getByRole('button', { name: /Authenticator application/ }));
  expect(record.posts).toHaveLength(1);
  expect(await a11yViolations()).toEqual([]);
});

test('without a formAction a method calls onSelect; an empty list renders nothing', async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  const { container, rerender } = render(<AuthenticatorList options={options} onSelect={onSelect} testID="methods" />);
  const app = screen.getByRole('button', { name: /Authenticator application/ });
  expect(app).toHaveAttribute('type', 'button');
  expect(app).toHaveTextContent('Enter a code.');
  await user.click(app);
  expect(onSelect).toHaveBeenCalledWith('e1');
  expect(record.posts).toHaveLength(0);
  rerender(<AuthenticatorList options={[]} onSelect={onSelect} />);
  expect(container).toBeEmptyDOMElement();
});

test('the heading comes from the Arabic catalog, labels win, and the list mirrors', () => {
  const { rerender } = render(
    <I18nProvider locale="ar" messages={{ 'authenticatorList.heading': 'اختر طريقة تسجيل الدخول' }}>
      <AuthenticatorList options={options} />
    </I18nProvider>,
  );
  expect(screen.getByRole('region', { name: 'اختر طريقة تسجيل الدخول' }).closest('[dir]')).toHaveAttribute('dir', 'rtl');
  rerender(
    <I18nProvider locale="ar">
      <AuthenticatorList options={options} labels={{ heading: 'طرق أخرى' }} />
    </I18nProvider>,
  );
  expect(screen.getByRole('heading', { name: 'طرق أخرى' })).toBeInTheDocument();
});
