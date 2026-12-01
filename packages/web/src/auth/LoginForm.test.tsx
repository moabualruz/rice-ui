import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { I18nProvider } from '../i18n';
import { capturePosts, entries } from '../test/authPost';
import { a11yViolations } from '../test/axe';
import { LoginForm } from './LoginForm';

const record = capturePosts();

test('with a formAction it posts Keycloak field names, the hidden fields and rememberMe=on, then blocks a double post', async () => {
  const user = userEvent.setup();
  render(
    <LoginForm
      identifier="usernameOrEmail"
      password
      rememberMe
      formAction="https://kc.example/realms/r/login-actions/authenticate?session_code=x"
      hiddenFields={{ credentialId: '' }}
      resetPassword={{ label: 'Forgot password?', href: '/reset' }}
    />,
  );
  const form = document.querySelector('form');
  expect(form).toHaveAttribute('method', 'post');
  expect(form).toHaveAttribute('action', 'https://kc.example/realms/r/login-actions/authenticate?session_code=x');
  expect(document.querySelector('input[type="hidden"][name="credentialId"]')).not.toBeNull();
  const username = screen.getByRole('textbox', { name: 'Username or email' });
  expect(username).toHaveAttribute('name', 'username');
  expect(username).toHaveAttribute('autocomplete', 'username');
  await user.type(username, 'ada');
  await user.type(screen.getByLabelText('Password'), 'secret');
  await user.click(screen.getByRole('checkbox', { name: 'Remember me' }));
  expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute('href', '/reset');
  const submit = screen.getByRole('button', { name: 'Sign in' });
  await user.click(submit);
  expect(record.posts).toHaveLength(1);
  const [post] = record.posts;
  expect(entries(post, 'username')).toEqual(['ada']);
  expect(entries(post, 'password')).toEqual(['secret']);
  expect(entries(post, 'rememberMe')).toEqual(['on']);
  expect(entries(post, 'credentialId')).toEqual(['']);
  expect(post?.submitter).toBeNull();
  const busy = screen.getByRole('button', { name: 'Signing in' });
  expect(busy).toHaveAttribute('aria-busy', 'true');
  expect(busy).toHaveAttribute('type', 'submit');
  expect(busy).not.toBeDisabled();
  await user.click(busy);
  expect(record.posts).toHaveLength(1);
  expect(record.prevented).toBe(1);
  expect(await a11yViolations()).toEqual([]);
});

test('without a formAction it calls onSubmit with the values and never posts', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<LoginForm identifier="email" password rememberMe="checked" defaultUsername="ada@example.com" onSubmit={onSubmit} />);
  expect(document.querySelector('form')).not.toHaveAttribute('method');
  const email = screen.getByRole('textbox', { name: 'Email' });
  expect(email).toHaveValue('ada@example.com');
  expect(email).toHaveAttribute('autocomplete', 'email');
  expect(screen.getByRole('checkbox', { name: 'Remember me' })).toBeChecked();
  await user.type(screen.getByLabelText('Password'), 'pw{Enter}');
  expect(onSubmit).toHaveBeenCalledWith({ username: 'ada@example.com', password: 'pw', rememberMe: true });
  expect(record.posts).toHaveLength(0);
});

test('the in-app entry is the button alone; isPending blocks the submit; field errors are shown', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  const { rerender } = render(<LoginForm identifier="none" password={false} onSubmit={onSubmit} />);
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByLabelText('Password')).toBeNull();
  rerender(<LoginForm identifier="none" password={false} isPending onSubmit={onSubmit} />);
  await user.click(screen.getByRole('button', { name: 'Signing in' }));
  expect(onSubmit).not.toHaveBeenCalled();
  rerender(<LoginForm identifier="username" password errors={{ username: 'Invalid username or password.', password: 'Try again.' }} onSubmit={onSubmit} />);
  expect(screen.getByRole('textbox', { name: 'Username' })).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByText('Invalid username or password.')).toBeInTheDocument();
  expect(screen.getByText('Try again.')).toBeInTheDocument();
  expect(await a11yViolations()).toEqual([]);
});

test('the words come from the Arabic catalog, a labels prop wins, and the form mirrors', () => {
  render(
    <I18nProvider locale="ar" messages={{ 'loginForm.username': 'اسم المستخدم', 'loginForm.submit': 'تسجيل الدخول' }}>
      <LoginForm identifier="username" password={false} labels={{ submit: 'دخول' }} />
    </I18nProvider>,
  );
  expect(screen.getByRole('textbox', { name: 'اسم المستخدم' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'دخول' })).toBeInTheDocument();
  expect(document.querySelector('form')?.closest('[dir]')).toHaveAttribute('dir', 'rtl');
});
