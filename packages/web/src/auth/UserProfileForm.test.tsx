import { type KeycloakProfileAttribute, normalizeUserProfile } from '@moabualruz/rice-ui-core/auth';
import { defaultUserProfileFormLabels } from '@moabualruz/rice-ui-core/contracts';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { I18nProvider } from '../i18n';
import { capturePosts, entries } from '../test/authPost';
import { a11yViolations } from '../test/axe';
import { problemText, UserProfileForm } from './UserProfileForm';

const record = capturePosts();

test('a required __proto__ attribute keeps its own error', async () => {
  const onSubmit = vi.fn();
  const fields = normalizeUserProfile([{ name: '__proto__', displayName: 'Color', required: true }]);
  render(<UserProfileForm fields={fields} onSubmit={onSubmit} />);
  await userEvent.setup().click(screen.getByRole('button', { name: 'Save' }));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByText('Color is required.')).toBeInTheDocument();
});

const every: KeycloakProfileAttribute[] = [
  { name: 'tenant', values: ['t1', 't2'], annotations: { inputType: 'hidden' } },
  { name: 'bio', displayName: 'About you', annotations: { inputType: 'textarea', inputHelperTextAfter: 'Public.' } },
  { name: 'email', displayName: 'Email', validators: { email: {} }, autocomplete: 'email' },
  { name: 'phone', displayName: 'Phone', annotations: { inputType: 'html5-tel' } },
  { name: 'website', displayName: 'Website', annotations: { inputType: 'html5-url' } },
  { name: 'age', displayName: 'Age', annotations: { inputType: 'html5-number' } },
  { name: 'birthday', displayName: 'Birthday', annotations: { inputType: 'html5-date' } },
  { name: 'meeting', displayName: 'Meeting', annotations: { inputType: 'html5-datetime-local' } },
  { name: 'country', displayName: 'Country', validators: { options: { options: ['de', 'jo'] } }, annotations: { inputOptionLabels: { de: 'Germany', jo: 'Jordan' } } },
  { name: 'languages', displayName: 'Languages', multivalued: true, validators: { options: { options: ['en', 'de', 'ar'] } } },
  { name: 'plan', displayName: 'Plan', validators: { options: { options: ['free', 'team'] } }, annotations: { inputType: 'select-radiobuttons' } },
  { name: 'topics', displayName: 'Topics', validators: { options: { options: ['news', 'releases'] } }, annotations: { inputType: 'multiselect-checkboxes' } },
  { name: 'aliases', displayName: 'Aliases', multivalued: true, values: ['ada'] },
  { name: 'nickname', displayName: 'Nickname' },
];

test('a rejected submit focuses the interactive control for every input kind and announces the errors', async () => {
  const user = userEvent.setup();
  const [hidden, ...fields] = normalizeUserProfile(every.map((item) => ({ ...item, required: true, values: undefined })));
  for (const item of fields) {
    const { container, unmount } = render(<UserProfileForm fields={[hidden, item]} password={{ confirm: true }} />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const control =
      item.input === 'select' || item.input === 'multiselect'
        ? screen.getByRole('button', { name: new RegExp(item.label) })
        : container.querySelector(`input[name="${item.name}"], textarea[name="${item.name}"]`);
    expect.soft(control, item.input).toHaveFocus();
    expect.soft(screen.queryByRole('alert'), item.input).toHaveTextContent(`${item.label} is required.`);
    unmount();
  }
  render(<UserProfileForm fields={[hidden]} password={{ confirm: true }} />);
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByLabelText(/^Password/)).toHaveFocus();
  await user.keyboard('text');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByLabelText(/^Confirm password/)).toHaveFocus();
});

test('every input kind posts under its attribute name, one entry per value, with the hidden attributes', async () => {
  const user = userEvent.setup();
  render(<UserProfileForm fields={normalizeUserProfile(every)} formAction="/login-actions/update-profile" hiddenFields={{ tab_id: 't' }} />);
  expect(screen.getByRole('textbox', { name: 'About you' }).tagName).toBe('TEXTAREA');
  expect(screen.getByText('Public.')).toBeInTheDocument();
  for (const [name, type] of [
    ['Email', 'email'],
    ['Phone', 'tel'],
    ['Website', 'url'],
    ['Nickname', 'text'],
  ])
    expect(screen.getByRole('textbox', { name })).toHaveAttribute('type', type);
  expect(screen.getByRole('textbox', { name: 'Email' })).toHaveAttribute('autocomplete', 'email');
  expect(screen.getByLabelText('Age')).toHaveAttribute('type', 'number');
  expect(screen.getByLabelText('Birthday')).toHaveAttribute('type', 'date');
  expect(screen.getByLabelText('Meeting')).toHaveAttribute('type', 'datetime-local');

  await user.type(screen.getByRole('textbox', { name: 'About you' }), 'Hello');
  await user.type(screen.getByRole('textbox', { name: 'Email' }), 'ada@example.com');
  await user.type(screen.getByRole('textbox', { name: 'Phone' }), '+962');
  await user.type(screen.getByLabelText('Age'), '36');
  await user.click(screen.getByRole('button', { name: /Country/ }));
  await user.click(screen.getByRole('option', { name: 'Jordan' }));
  await user.click(screen.getByRole('button', { name: /Languages/ }));
  await user.click(screen.getByRole('option', { name: 'en' }));
  await user.click(screen.getByRole('option', { name: 'ar' }));
  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('radio', { name: 'team' }));
  await user.click(screen.getByRole('checkbox', { name: 'news' }));
  await user.click(screen.getByRole('checkbox', { name: 'releases' }));
  await user.click(screen.getByRole('button', { name: 'Add Aliases' }));
  await user.type(screen.getByRole('textbox', { name: 'Aliases 2' }), 'countess');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  expect(record.posts).toHaveLength(1);
  const [post] = record.posts;
  expect(post?.action).toBe('/login-actions/update-profile');
  expect(entries(post, 'tenant')).toEqual(['t1', 't2']);
  expect(entries(post, 'tab_id')).toEqual(['t']);
  expect(entries(post, 'bio')).toEqual(['Hello']);
  expect(entries(post, 'email')).toEqual(['ada@example.com']);
  expect(entries(post, 'phone')).toEqual(['+962']);
  expect(entries(post, 'age')).toEqual(['36']);
  expect(entries(post, 'country')).toEqual(['jo']);
  expect(entries(post, 'languages').sort()).toEqual(['ar', 'en']);
  expect(entries(post, 'plan')).toEqual(['team']);
  expect(entries(post, 'topics')).toEqual(['news', 'releases']);
  expect(entries(post, 'aliases')).toEqual(['ada', 'countess']);
  expect(screen.getByRole('button', { name: 'Saving' })).toHaveAttribute('aria-busy', 'true');
});

test('removing a value focuses the next input or the previous one at the end', async () => {
  const user = userEvent.setup();
  const fields = normalizeUserProfile([{ name: 'aliases', displayName: 'Aliases', multivalued: true, values: ['a', 'b', 'c'] }]);
  render(<UserProfileForm fields={fields} />);
  for (const index of [2, 1]) {
    screen.getByRole('button', { name: `Remove Aliases ${index}` }).focus();
    await user.keyboard('{Enter}');
    const input = screen.getByRole('textbox', { name: `Aliases ${index}` });
    expect(input).toHaveValue('c');
    expect(input).toHaveFocus();
  }
  await user.click(screen.getByRole('button', { name: 'Add Aliases' }));
  await user.click(screen.getByRole('button', { name: 'Remove Aliases 2' }));
  expect(screen.getByRole('textbox', { name: 'Aliases 1' })).toHaveFocus();
});

test('a value of a multivalued attribute can be removed, and the add button stops at the maximum', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  const fields = normalizeUserProfile([{ name: 'aliases', displayName: 'Aliases', multivalued: true, values: ['a', 'b'], validators: { multivalued: { max: 2 } } }]);
  render(<UserProfileForm fields={fields} onSubmit={onSubmit} />);
  expect(screen.queryByRole('button', { name: 'Add Aliases' })).toBeNull();
  expect(screen.getByRole('group', { name: 'Aliases' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Remove Aliases 1' }));
  expect(screen.getByRole('textbox', { name: 'Aliases 1' })).toHaveValue('b');
  expect(screen.queryByRole('button', { name: /Remove/ })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(onSubmit).toHaveBeenCalledWith({ attributes: { aliases: ['b'] } });
});

test('fields are checked on blur with the labels templates; a server error wins; a refused submit focuses the first problem', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  const fields = normalizeUserProfile([
    { name: 'username', displayName: 'Username', required: true, validators: { length: { min: 3 } } },
    { name: 'email', displayName: 'Email', required: true, validators: { email: {} } },
    { name: 'code', displayName: 'Code', validators: { pattern: { pattern: '^[0-9]+$', 'error-message': 'Digits only.' } } },
    { name: 'aliases', displayName: 'Aliases', multivalued: true, required: true },
  ]);
  const { rerender } = render(<UserProfileForm fields={fields} onSubmit={onSubmit} />);
  const username = screen.getByRole('textbox', { name: /Username/ });
  await user.type(username, 'ab');
  await user.tab();
  expect(screen.getByText('Username needs at least 3 characters.')).toBeInTheDocument();
  await user.type(username, 'c');
  expect(screen.queryByText('Username needs at least 3 characters.')).toBeNull();
  await user.type(screen.getByRole('textbox', { name: /Email/ }), 'nope');
  await user.tab();
  expect(screen.getByText('Email is not a valid email address.')).toBeInTheDocument();
  await user.type(screen.getByRole('textbox', { name: 'Code' }), 'x1');
  await user.tab();
  expect(screen.getByText('Digits only.')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByText('Aliases is required.')).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: /Email/ })).toHaveFocus();
  expect(screen.getByRole('textbox', { name: 'Aliases 1' })).toHaveAttribute('aria-invalid', 'true');

  rerender(<UserProfileForm fields={fields} onSubmit={onSubmit} errors={{ email: 'Email already exists.' }} />);
  expect(screen.getByText('Email already exists.')).toBeInTheDocument();
  expect(screen.queryByText('Email is not a valid email address.')).toBeNull();
  expect(await a11yViolations()).toEqual([]);
});

test('registration adds the password, its confirmation and the policy hints; a mismatch stops the submit', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(
    <UserProfileForm
      fields={normalizeUserProfile([{ name: 'username', displayName: 'Username', required: true }])}
      password={{ confirm: true, policy: { length: 8, notUsername: true } }}
      identity={{ username: 'ada' }}
      actions={[{ label: 'Back to sign in', href: '/login' }]}
      onSubmit={onSubmit}
    />,
  );
  expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByText('Password is required.')).toBeInTheDocument();
  await user.type(screen.getByRole('textbox', { name: /Username/ }), 'ada');
  const secret = screen.getByLabelText(/^Password/);
  await user.type(secret, 'long-enough');
  expect(screen.queryByText('Password is required.')).toBeNull();
  const hints = screen.getByText('Password requirements').parentElement as HTMLElement;
  expect(secret.getAttribute('aria-describedby')).toContain(hints.id);
  expect(hints).toHaveTextContent('At least 8 charactersMet');
  const confirm = screen.getByLabelText(/^Confirm password/);
  await user.type(confirm, 'long-enougX');
  await user.tab();
  expect(screen.getByText('The passwords do not match.')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(onSubmit).not.toHaveBeenCalled();
  await user.clear(confirm);
  await user.type(confirm, 'long-enough');
  expect(screen.queryByText('The passwords do not match.')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(onSubmit).toHaveBeenCalledWith({ attributes: { username: ['ada'] }, password: 'long-enough' });
});

test('server errors reach the password fields; posting uses password and password-confirm', async () => {
  const user = userEvent.setup();
  render(<UserProfileForm fields={[]} password={{ confirm: true }} errors={{ password: 'Too weak.', 'password-confirm': 'Mismatch on the server.' }} formAction="/register" />);
  expect(screen.getByText('Too weak.')).toBeInTheDocument();
  expect(screen.getByText('Mismatch on the server.')).toBeInTheDocument();
  await user.type(screen.getByLabelText(/^Password/), 'pw-123456');
  await user.type(screen.getByLabelText(/^Confirm password/), 'pw-123456');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(entries(record.posts[0], 'password')).toEqual(['pw-123456']);
  expect(entries(record.posts[0], 'password-confirm')).toEqual(['pw-123456']);
});

test('groups become fieldsets with header and description; read-only choices still post; controlled values report changes', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const fields = normalizeUserProfile([
    { name: 'firstName', displayName: 'First name' },
    { name: 'phone', displayName: 'Phone', group: { name: 'contact', displayHeader: 'Contact', displayDescription: 'How to reach you.' } },
    { name: 'region', displayName: 'Region', readOnly: true, value: 'eu', validators: { options: { options: ['eu', 'us'] } } },
    { name: 'tags', displayName: 'Tags', readOnly: true, multivalued: true, values: ['a'], validators: { options: { options: ['a', 'b'] } } },
  ]);
  render(<UserProfileForm fields={fields} values={{ firstName: ['Ada'], phone: [''], region: ['eu'], tags: ['a'] }} onChange={onChange} formAction="/p" />);
  const group = screen.getByRole('group', { name: 'Contact' });
  expect(within(group).getByText('How to reach you.')).toBeInTheDocument();
  expect(within(group).getByRole('textbox', { name: 'Phone' })).toBeInTheDocument();
  await user.type(screen.getByRole('textbox', { name: 'First name' }), '!');
  expect(onChange).toHaveBeenLastCalledWith({ firstName: ['Ada!'], phone: [''], region: ['eu'], tags: ['a'] });
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(entries(record.posts[0], 'region')).toContain('eu');
  expect(entries(record.posts[0], 'tags')).toContain('a');
});

test('problemText fills every template', () => {
  const l = defaultUserProfileFormLabels;
  expect(problemText({ code: 'values-max', max: 2 }, 'Tags', l)).toBe('Tags allows at most 2 values.');
  expect(problemText({ code: 'number-min', min: 1 }, 'Age', l)).toBe('Age must be at least 1.');
  expect(problemText({ code: 'pattern' }, 'Code', l)).toBe('Code is not in the expected format.');
  expect(problemText({ code: 'option' }, 'Plan', l)).toBe('Choose one of the listed values for Plan.');
});

test('the words come from the Arabic catalog, labels win, and the form mirrors', async () => {
  const user = userEvent.setup();
  render(
    <I18nProvider locale="ar" messages={{ 'userProfileForm.required': '{label} مطلوب.', 'field.required': 'مطلوب' }}>
      <UserProfileForm fields={normalizeUserProfile([{ name: 'firstName', displayName: 'الاسم', required: true }])} labels={{ submit: 'حفظ' }} onSubmit={() => {}} />
    </I18nProvider>,
  );
  await user.click(screen.getByRole('button', { name: 'حفظ' }));
  expect(screen.getByText('الاسم مطلوب.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'حفظ' }).closest('[dir]')).toHaveAttribute('dir', 'rtl');
});
