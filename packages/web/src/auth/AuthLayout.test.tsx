import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { I18nProvider } from '../i18n';
import { a11yViolations } from '../test/axe';
import { AuthLayout } from './AuthLayout';

test('the page message stays mounted across edits and announces each save only once', () => {
  const page = (text?: string) => (
    <AuthLayout title="Profile" message={text ? { tone: 'info', text } : undefined}>
      <p>Fields</p>
    </AuthLayout>
  );
  const { rerender } = render(page('Saved.'));
  const status = screen.getByRole('status');
  rerender(page());
  expect(status).toBeInTheDocument();
  expect(status).toBeEmptyDOMElement();
  rerender(page('Saving'));
  expect(status).toHaveTextContent('Saving');
  rerender(page('Saved.'));
  expect(status).toHaveTextContent('Saved.');
  const observer = new MutationObserver(() => {});
  observer.observe(status, { subtree: true, characterData: true, childList: true });
  rerender(page('Saved.'));
  expect(observer.takeRecords()).toHaveLength(0);
  observer.disconnect();
});

test('a main landmark with the realm name, the focused heading, the slots and the attempted username', async () => {
  const user = userEvent.setup();
  const restart = vi.fn();
  render(
    <AuthLayout
      title="Sign in"
      realmName="Rice"
      header={<span>header slot</span>}
      footer={<span>footer slot</span>}
      attemptedUsername={{ username: 'ada', restart: { label: 'Restart', onPress: restart } }}
      testID="layout"
    >
      <p>content</p>
    </AuthLayout>,
  );
  const main = screen.getByRole('main');
  expect(main).toHaveAttribute('data-testid', 'layout');
  const heading = screen.getByRole('heading', { level: 1, name: 'Sign in' });
  expect(heading).toHaveFocus();
  expect(screen.getByText('Rice')).toBeInTheDocument();
  expect(screen.getByText('header slot')).toBeInTheDocument();
  expect(screen.getByText('footer slot')).toBeInTheDocument();
  expect(screen.getByText('Signing in as ada')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Restart' }));
  expect(restart).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(await a11yViolations()).toEqual([]);
});

test('an error message is an alert, another tone a status, a restart href a link; the text is never markup', () => {
  const { rerender } = render(
    <AuthLayout title="Sign in" message={{ tone: 'error', text: '<i>Invalid</i> username or password.' }}>
      <p>content</p>
    </AuthLayout>,
  );
  expect(screen.getByRole('alert')).toHaveTextContent('<i>Invalid</i> username or password.');
  expect(document.querySelector('i')).toBeNull();
  rerender(
    <AuthLayout title="Sign in" message={{ tone: 'success', text: 'Saved.' }} attemptedUsername={{ username: 'ada', restart: { label: 'Restart', href: '/restart' } }}>
      <p>content</p>
    </AuthLayout>,
  );
  expect(screen.getByRole('status')).toHaveTextContent('Saved.');
  expect(screen.getByRole('link', { name: 'Restart' })).toHaveAttribute('href', '/restart');
});

test('the signing-in words come from the Arabic catalog or labels and the frame mirrors', () => {
  const { rerender } = render(
    <I18nProvider locale="ar" messages={{ 'authLayout.signingInAs': 'تسجيل الدخول باسم {username}' }}>
      <AuthLayout title="تسجيل الدخول" attemptedUsername={{ username: 'ada', restart: { label: 'إعادة', href: '/r' } }}>
        <p>محتوى</p>
      </AuthLayout>
    </I18nProvider>,
  );
  expect(screen.getByText('تسجيل الدخول باسم ada')).toBeInTheDocument();
  expect(screen.getByRole('main').closest('[dir]')).toHaveAttribute('dir', 'rtl');
  rerender(
    <I18nProvider locale="ar">
      <AuthLayout title="t" labels={{ signingInAs: 'باسم {username}' }} attemptedUsername={{ username: 'ada', restart: { label: 'إعادة', href: '/r' } }}>
        <p>محتوى</p>
      </AuthLayout>
    </I18nProvider>,
  );
  expect(screen.getByText('باسم ada')).toBeInTheDocument();
});
