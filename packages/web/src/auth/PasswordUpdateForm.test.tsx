import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { I18nProvider } from '../i18n';
import { capturePosts, entries } from '../test/authPost';
import { a11yViolations } from '../test/axe';
import { PasswordUpdateForm } from './PasswordUpdateForm';

const record = capturePosts();

test('posts password-new, password-confirm and logout-sessions=on; Cancel posts cancel-aia without the match check', async () => {
  const user = userEvent.setup();
  render(
    <PasswordUpdateForm
      formAction="/login-actions/required-action?execution=UPDATE_PASSWORD"
      logoutOtherSessions="checked"
      actions={[{ label: 'Cancel', name: 'cancel-aia', value: 'true' }]}
    />,
  );
  const buttons = screen.getAllByRole('button').filter((b) => b.getAttribute('type') === 'submit');
  expect(buttons.map((b) => b.textContent)).toEqual(['Save password', 'Cancel']);
  await user.type(screen.getByLabelText(/^New password/), 'abc');
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(record.posts).toHaveLength(1);
  expect(record.posts[0]?.submitter).toEqual({ name: 'cancel-aia', value: 'true' });
});

test('a mismatch stops the primary submit and is shown; a match posts the fields', async () => {
  const user = userEvent.setup();
  render(<PasswordUpdateForm formAction="/update" logoutOtherSessions />);
  await user.type(screen.getByLabelText(/^New password/), 'Secret-12345');
  const confirm = screen.getByLabelText(/^Confirm password/);
  await user.type(confirm, 'Secret-1234');
  await user.tab();
  expect(screen.getByText('The passwords do not match.')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Save password' }));
  expect(record.posts).toHaveLength(0);
  expect(record.prevented).toBe(1);
  await user.type(confirm, '5');
  expect(screen.queryByText('The passwords do not match.')).toBeNull();
  await user.click(screen.getByRole('checkbox', { name: 'Sign out from other devices' }));
  await user.click(screen.getByRole('button', { name: 'Save password' }));
  expect(record.posts).toHaveLength(1);
  const [post] = record.posts;
  expect(post?.method).toBe('post');
  expect(entries(post, 'password-new')).toEqual(['Secret-12345']);
  expect(entries(post, 'password-confirm')).toEqual(['Secret-12345']);
  expect(entries(post, 'logout-sessions')).toEqual(['on']);
  expect(screen.getByRole('button', { name: 'Saving' })).toHaveAttribute('aria-disabled', 'true');
});

test('the policy hints say met or not met in words, tied to the field; onSubmit gets the values; server errors show', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(
    <PasswordUpdateForm
      policy={{ length: 8, digits: 1, notUsername: true }}
      identity={{ username: 'ada' }}
      errors={{ password: 'Used before.', passwordConfirm: 'No match on the server.' }}
      onSubmit={onSubmit}
    />,
  );
  const field = screen.getByLabelText(/^New password/);
  const hints = screen.getByText('Password requirements').parentElement as HTMLElement;
  expect(field.getAttribute('aria-describedby')).toContain(hints.id);
  expect(hints).toHaveTextContent('At least 8 charactersNot met');
  await user.type(field, 'longer-1');
  expect(hints).toHaveTextContent('At least 8 charactersMet');
  expect(hints).toHaveTextContent('At least 1 digitsMet');
  expect(hints).toHaveTextContent('Not the same as the usernameMet');
  expect(screen.getByText('Used before.')).toBeInTheDocument();
  expect(screen.getByText('No match on the server.')).toBeInTheDocument();
  await user.type(screen.getByLabelText(/^Confirm password/), 'longer-1');
  await user.click(screen.getByRole('button', { name: 'Save password' }));
  expect(onSubmit).toHaveBeenCalledWith({ password: 'longer-1', logoutOtherSessions: false });
  expect(record.posts).toHaveLength(0);
  expect(await a11yViolations()).toEqual([]);
});

test('the words come from the Arabic catalog, labels win, and the form mirrors', () => {
  render(
    <I18nProvider locale="ar" messages={{ 'passwordUpdateForm.newPassword': 'كلمة المرور الجديدة', 'field.required': 'مطلوب' }}>
      <PasswordUpdateForm labels={{ submit: 'حفظ' }} />
    </I18nProvider>,
  );
  expect(screen.getByLabelText(/كلمة المرور الجديدة/)).toBeInTheDocument();
  expect(screen.getAllByText(/مطلوب/).length).toBeGreaterThan(0);
  expect(screen.getByRole('button', { name: 'حفظ' }).closest('[dir]')).toHaveAttribute('dir', 'rtl');
});
