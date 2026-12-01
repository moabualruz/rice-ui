import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { I18nProvider } from '../i18n';
import { capturePosts, entries } from '../test/authPost';
import { a11yViolations } from '../test/axe';
import { AuthCodeForm } from './AuthCodeForm';

const record = capturePosts();
const devices = [
  { id: 'c1', label: 'Phone' },
  { id: 'c2', label: 'Tablet' },
];

test('an OTP posts under its field name with the chosen credential as selectedCredentialId', async () => {
  const user = userEvent.setup();
  render(<AuthCodeForm fieldName="otp" kind="otp" credentials={devices} defaultCredentialId="c2" formAction="/authenticate" hiddenFields={{ tab: 't' }} />);
  const code = screen.getByRole('textbox', { name: /One-time code/ });
  expect(code).toHaveAttribute('name', 'otp');
  expect(code).toHaveAttribute('inputmode', 'numeric');
  expect(code).toHaveAttribute('autocomplete', 'one-time-code');
  expect(screen.getByRole('radio', { name: 'Tablet' })).toBeChecked();
  await user.click(screen.getByRole('radio', { name: 'Phone' }));
  await user.type(code, '123456{Enter}');
  expect(record.posts).toHaveLength(1);
  const [post] = record.posts;
  expect(entries(post, 'otp')).toEqual(['123456']);
  expect(entries(post, 'selectedCredentialId')).toEqual(['c1']);
  expect(entries(post, 'tab')).toEqual(['t']);
  expect(await a11yViolations()).toEqual([]);
});

test('a single credential travels hidden under credentialFieldName; a named action posts as the submitter', async () => {
  const user = userEvent.setup();
  render(
    <AuthCodeForm
      fieldName="recoveryCodeInput"
      kind="text"
      credentials={[{ id: 'only', label: 'Phone' }]}
      credentialFieldName="credentialId"
      formAction="/authenticate"
      actions={[{ label: 'Try another way', name: 'tryAnotherWay', value: 'on' }]}
    />,
  );
  expect(screen.queryByRole('radiogroup')).toBeNull();
  const code = screen.getByRole('textbox', { name: /One-time code/ });
  expect(code).toHaveAttribute('autocomplete', 'off');
  await user.click(screen.getByRole('button', { name: 'Try another way' }));
  expect(entries(record.posts[0], 'credentialId')).toEqual(['only']);
  expect(record.posts[0]?.submitter).toEqual({ name: 'tryAnotherWay', value: 'on' });
});

test('a credential choice without a code calls onSubmit and shows the error on the choice', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<AuthCodeForm kind="otp" credentials={devices} error="Choose a device." onSubmit={onSubmit} />);
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.getByText('Choose a device.')).toBeInTheDocument();
  await user.click(screen.getByRole('radio', { name: 'Tablet' }));
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(onSubmit).toHaveBeenCalledWith({ code: '', credentialId: 'c2' });
  expect(record.posts).toHaveLength(0);
});

test('without credentials onSubmit gets the code alone; the error marks the code field', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<AuthCodeForm fieldName="device_user_code" kind="text" error="Invalid code." onSubmit={onSubmit} testID="code" />);
  const code = screen.getByTestId('code-code');
  expect(code).toHaveAttribute('aria-invalid', 'true');
  await user.type(code, 'ABCD-EFGH');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(onSubmit).toHaveBeenCalledWith({ code: 'ABCD-EFGH' });
});

test('the words come from the Arabic catalog, labels win, and the form mirrors', () => {
  render(
    <I18nProvider locale="ar" messages={{ 'authCodeForm.code': 'رمز', 'authCodeForm.credential': 'الجهاز' }}>
      <AuthCodeForm fieldName="otp" kind="otp" credentials={devices} labels={{ submit: 'دخول' }} />
    </I18nProvider>,
  );
  expect(screen.getByRole('textbox', { name: /رمز/ })).toBeInTheDocument();
  expect(screen.getByRole('radiogroup', { name: 'الجهاز' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'دخول' }).closest('[dir]')).toHaveAttribute('dir', 'rtl');
});
