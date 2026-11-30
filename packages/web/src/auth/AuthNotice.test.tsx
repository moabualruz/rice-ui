import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { I18nProvider } from '../i18n';
import { capturePosts, entries } from '../test/authPost';
import { a11yViolations } from '../test/axe';
import { AuthNotice } from './AuthNotice';

const record = capturePosts();

test('paragraphs, items and actions render as text, with links and in-app buttons', async () => {
  const user = userEvent.setup();
  const onPress = vi.fn();
  render(
    <AuthNotice
      tone="warning"
      paragraphs={['First line\nsecond line', '<b>not markup</b>']}
      items={['Verify email', 'Update password']}
      actions={[
        { label: 'Back to application', href: '/app' },
        { label: 'Try again', onPress, variant: 'primary' },
        { label: 'Later', onPress, variant: 'link' },
      ]}
      testID="notice"
    />,
  );
  expect(screen.getByTestId('notice')).toHaveTextContent('First line');
  expect(screen.getByText('<b>not markup</b>')).toBeInTheDocument();
  expect(document.querySelector('b')).toBeNull();
  expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Verify email', 'Update password']);
  expect(screen.getByRole('link', { name: 'Back to application' })).toHaveAttribute('href', '/app');
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(document.querySelector('[data-tone="warn"]')).not.toBeNull();
  expect(document.querySelector('form')).toBeNull();
  expect(await a11yViolations()).toEqual([]);
});

test('with a formAction the named actions post as submit buttons with the hidden fields, then turn busy', async () => {
  const user = userEvent.setup();
  render(
    <AuthNotice
      tone="error"
      paragraphs={['Do you want to sign out?']}
      formAction="https://kc.example/logout"
      hiddenFields={{ session_code: 'c1' }}
      actions={[
        { label: 'Sign out', name: 'confirmLogout', value: 'true', variant: 'primary' },
        { label: 'Stay', href: '/stay', variant: 'secondary' },
      ]}
    />,
  );
  const form = document.querySelector('form');
  expect(form).toHaveAttribute('method', 'post');
  expect(form).toHaveAttribute('action', 'https://kc.example/logout');
  const button = screen.getByRole('button', { name: 'Sign out' });
  expect(button).toHaveAttribute('type', 'submit');
  expect(button).toHaveAttribute('name', 'confirmLogout');
  expect(screen.getByRole('link', { name: 'Stay' })).toHaveAttribute('href', '/stay');
  await user.click(button);
  expect(record.posts).toHaveLength(1);
  expect(entries(record.posts[0], 'session_code')).toEqual(['c1']);
  expect(entries(record.posts[0], 'confirmLogout')).toEqual(['true']);
  expect(button).toHaveAttribute('aria-disabled', 'true');
  expect(button).not.toBeDisabled();
  await user.click(button);
  expect(record.posts).toHaveLength(1);
  expect(record.prevented).toBe(1);
  expect(await a11yViolations()).toEqual([]);
});

test('a page restored from the back-forward cache can post again', async () => {
  const user = userEvent.setup();
  render(<AuthNotice paragraphs={['Confirm']} formAction="/x" actions={[{ label: 'Yes', name: 'accept', value: 'yes' }]} />);
  await user.click(screen.getByRole('button', { name: 'Yes' }));
  const restored = new Event('pageshow') as PageTransitionEvent;
  Object.defineProperty(restored, 'persisted', { value: true });
  window.dispatchEvent(restored);
  await user.click(await screen.findByRole('button', { name: 'Yes' }));
  expect(record.posts).toHaveLength(2);
});

test('mirrors inside an Arabic provider', () => {
  render(
    <I18nProvider locale="ar">
      <AuthNotice paragraphs={['نص']} />
    </I18nProvider>,
  );
  expect(screen.getByText('نص').closest('[dir]')).toHaveAttribute('dir', 'rtl');
});
