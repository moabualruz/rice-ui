import { type AuthProfileField, normalizeUserProfile } from '@moabualruz/rice-ui-core/auth/profile';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { AccessibilityInfo, Linking, StyleSheet } from 'react-native';

import { I18nProvider } from '../I18nProvider';
import { defaultUserProfileFormLabels } from './index';
import { problemText, UserProfileForm } from './UserProfileForm';

// The native UserProfileForm (docs/auth.md): the declarative user profile as kit controls.

jest.mock('@react-native-community/datetimepicker', () => {
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: () => <View /> };
});

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, 'setAccessibilityFocus').mockImplementation(() => undefined);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('a required __proto__ attribute keeps its own error', async () => {
  const onSubmit = jest.fn();
  const fields = normalizeUserProfile([{ name: '__proto__', displayName: 'Color', required: true }]);
  await render(<UserProfileForm fields={fields} onSubmit={onSubmit} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByText('Color is required.')).toBeTruthy();
});

const fields: AuthProfileField[] = normalizeUserProfile(
  [
    { name: 'username', displayName: 'Username', required: true, readOnly: true, value: 'ada' },
    { name: 'email', displayName: 'Email', required: true, validators: { email: {} }, value: 'ada@example.invalid' },
    { name: 'firstName', displayName: 'First name', required: true, validators: { length: { min: 2, max: 20 } }, group: 'personal' },
    { name: 'bio', displayName: 'About', annotations: { inputType: 'textarea', inputHelperTextBefore: 'A line or two' }, group: 'personal' },
    { name: 'phone', displayName: 'Phone', annotations: { inputType: 'html5-tel' }, multivalued: true, values: ['111', '222'] },
    { name: 'age', displayName: 'Age', annotations: { inputType: 'html5-number' }, validators: { integer: { min: 18 } } },
    { name: 'site', displayName: 'Website', annotations: { inputType: 'html5-url' }, validators: { uri: {} } },
    { name: 'born', displayName: 'Born', annotations: { inputType: 'html5-date' }, value: '1990-05-01' },
    { name: 'team', displayName: 'Team', validators: { options: { options: ['red', 'blue'] } } },
    { name: 'tags', displayName: 'Tags', annotations: { inputType: 'multiselect-checkboxes' }, validators: { options: { options: ['a', 'b'] } } },
    { name: 'plan', displayName: 'Plan', annotations: { inputType: 'select-radiobuttons' }, validators: { options: { options: ['free', 'pro'] } } },
    { name: 'tenant', displayName: 'Tenant', annotations: { inputType: 'hidden' }, value: 't-1' },
    { name: 'code', displayName: 'Code', validators: { pattern: { pattern: '^[A-Z]+$', 'error-message': 'Capitals only.' } } },
  ],
  { groups: [{ name: 'personal', displayHeader: 'Personal details', displayDescription: 'How we address you' }] },
);

test('group headers, kit controls per input kind, and hidden fields not drawn', async () => {
  await render(<UserProfileForm fields={fields} formAction="https://id.example.invalid/x" hiddenFields={{ a: 'b' }} />);
  expect(screen.getByRole('header', { name: 'Personal details' })).toBeTruthy();
  expect(screen.getByText('How we address you')).toBeTruthy();
  expect(screen.getByLabelText('Username, required, read only').props.editable).toBe(false);
  expect(screen.getByLabelText('Email, required').props.keyboardType).toBe('email-address');
  expect(screen.getByLabelText('About').props.multiline).toBe(true);
  expect(screen.getAllByLabelText('Phone')[0]?.props.keyboardType).toBe('phone-pad');
  expect(screen.getByLabelText('Age').props.keyboardType).toBe('decimal-pad');
  expect(screen.getByLabelText('Website').props.keyboardType).toBe('url');
  expect(screen.getByRole('button', { name: /Choose Born on a calendar, 1990-05-01/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Team, Choose' })).toBeTruthy();
  expect(screen.getByRole('checkbox', { name: 'a' })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'pro' })).toBeTruthy();
  expect(screen.queryByLabelText('Tenant')).toBeNull();
});

test('blur validation with the catalog templates, a realm pattern message, and a server error that wins', async () => {
  const { rerender } = await render(<UserProfileForm fields={fields} />);
  const first = screen.getByLabelText('First name, required');
  await fireEvent.changeText(first, 'A');
  await fireEvent(first, 'focus');
  await fireEvent(first, 'blur');
  expect(screen.getByText('First name needs at least 2 characters.')).toBeTruthy();
  const age = screen.getByLabelText('Age');
  await fireEvent.changeText(age, '12');
  await fireEvent(age, 'focus');
  await fireEvent(age, 'blur');
  expect(screen.getByText('Age must be at least 18.')).toBeTruthy();
  const code = screen.getByLabelText('Code');
  await fireEvent.changeText(code, 'abc');
  await fireEvent(code, 'focus');
  await fireEvent(code, 'blur');
  expect(screen.getByText('Capitals only.')).toBeTruthy();
  await rerender(<UserProfileForm fields={fields} errors={{ firstName: 'Taken by the server.' }} />);
  expect(screen.getByText('Taken by the server.')).toBeTruthy();
  expect(screen.queryByText('First name needs at least 2 characters.')).toBeNull();
});

test('submit blocks on problems, then sends the attributes and the password; choices validate on change', async () => {
  jest.useFakeTimers();
  const onSubmit = jest.fn();
  const onChange = jest.fn();
  await render(<UserProfileForm fields={fields} password={{ confirm: true, policy: { length: 8, digits: 1 } }} onSubmit={onSubmit} onChange={onChange} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByText('First name is required.')).toBeTruthy();
  expect(screen.getByText('Password is required.')).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText('First name, required'), 'Ada');
  await fireEvent.press(screen.getByRole('button', { name: 'Team, Choose' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'blue' }));
  await act(() => jest.runAllTimers());
  await fireEvent.press(screen.getByRole('checkbox', { name: 'b' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'pro' }));
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ team: ['blue'], tags: ['b'], plan: ['pro'] }));

  const password = screen.getByLabelText('Password, required');
  expect(password.props.secureTextEntry).toBe(true);
  await fireEvent.changeText(password, 'short');
  expect(screen.getByLabelText('At least 8 characters, Not met')).toBeTruthy();
  expect(screen.getByLabelText('At least 1 digits, Not met')).toBeTruthy();
  await fireEvent.changeText(password, 'longer-pass-1');
  expect(screen.getByLabelText('At least 8 characters, Met')).toBeTruthy();
  const confirm = screen.getByLabelText('Confirm password, required');
  await fireEvent.changeText(confirm, 'other');
  await fireEvent(confirm, 'focus');
  await fireEvent(confirm, 'blur');
  expect(screen.getByText('The passwords do not match.')).toBeTruthy();
  await fireEvent.changeText(confirm, 'longer-pass-1');
  await fireEvent(confirm, 'focus');
  await fireEvent(confirm, 'blur');
  expect(screen.queryByText('The passwords do not match.')).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(onSubmit).toHaveBeenCalledWith({
    attributes: expect.objectContaining({ username: ['ada'], firstName: ['Ada'], phone: ['111', '222'], team: ['blue'], tenant: ['t-1'] }),
    password: 'longer-pass-1',
  });
});

test('a multivalued text field adds and removes values with named buttons', async () => {
  const onChange = jest.fn();
  await render(<UserProfileForm fields={fields} onChange={onChange} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add Phone' }));
  expect(screen.getAllByLabelText('Phone')).toHaveLength(3);
  await fireEvent.changeText(screen.getAllByLabelText('Phone')[2] as never, '333');
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ phone: ['111', '222', '333'] }));
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Phone 1' }));
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ phone: ['222', '333'] }));
});

test('controlled values, a pending submit, secondary actions and the password field without confirmation', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  const onSubmit = jest.fn();
  function Controlled() {
    const [values, setValues] = useState<Record<string, string[]>>({ firstName: ['Grace'] });
    return (
      <UserProfileForm
        fields={fields.filter((f) => f.name === 'firstName')}
        values={values}
        onChange={setValues}
        password={{ confirm: false }}
        actions={[{ label: 'Back to login', href: 'https://id.example.invalid/login', variant: 'link' }]}
        isPending
        onSubmit={onSubmit}
      />
    );
  }
  await render(<Controlled />);
  expect(screen.getByLabelText('First name, required').props.value).toBe('Grace');
  await fireEvent.changeText(screen.getByLabelText('First name, required'), 'Hopper');
  expect(screen.getByLabelText('First name, required').props.value).toBe('Hopper');
  expect(screen.queryByLabelText('Confirm password, required')).toBeNull();
  expect(screen.queryByTestId('profile-password-policy')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Saving' }));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByRole('link', { name: 'Back to login' }).props.accessibilityState.disabled).toBe(true);
  open.mockRestore();
});

test('Arabic: the catalog words, label overrides and right to left layout', async () => {
  await render(
    <I18nProvider locale="ar" messages={{ 'userProfileForm.submit': 'حفظ', 'userProfileForm.required': '{label} مطلوب.' }}>
      <UserProfileForm fields={fields.filter((f) => f.name === 'firstName')} labels={{ addValue: 'unused' }} />
    </I18nProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'حفظ' }));
  expect(screen.getByText('First name مطلوب.')).toBeTruthy();
  expect(StyleSheet.flatten(screen.getByTestId('user-profile-form').props.style).direction).toBe('rtl');
});

test('the choice controls speak the field catalog words', async () => {
  const team = { ...(fields.find((f) => f.name === 'team') as AuthProfileField), required: true };
  await render(
    <I18nProvider locale="ar" messages={{ 'field.required': 'مطلوب' }}>
      <UserProfileForm fields={[team]} />
    </I18nProvider>,
  );
  expect(screen.getByRole('button', { name: 'Team, Choose, مطلوب' })).toBeTruthy();
});

test('a partial controlled map still submits every field, hidden ones included', async () => {
  const onSubmit = jest.fn();
  const some = fields.filter((f) => ['firstName', 'email', 'tenant'].includes(f.name));
  await render(<UserProfileForm fields={some} values={{ firstName: ['Grace'] }} onSubmit={onSubmit} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(onSubmit).toHaveBeenCalledWith({ attributes: { firstName: ['Grace'], email: ['ada@example.invalid'], tenant: ['t-1'] } });
});

test('problemText fills each template with the label and the bound', () => {
  const field = fields.find((f) => f.name === 'firstName') as AuthProfileField;
  const l = defaultUserProfileFormLabels;
  expect(problemText(l, field, { code: 'length-max', max: 20 })).toBe('First name allows at most 20 characters.');
  expect(problemText(l, field, { code: 'values-min', min: 2 })).toBe('First name needs at least 2 values.');
  expect(problemText(l, field, { code: 'pattern' })).toBe('First name is not in the expected format.');
  expect(problemText(l, field, { code: 'email' })).toBe('First name is not a valid email address.');
});
