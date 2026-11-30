import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n';
import { PasswordUpdateForm } from './PasswordUpdateForm';

const meta = {
  title: 'Auth/PasswordUpdateForm',
  component: PasswordUpdateForm,
  args: { policy: { length: 12, digits: 1, upperCase: 1, specialChars: 1, notUsername: true }, identity: { username: 'ada' }, logoutOtherSessions: 'checked', onSubmit: () => {} },
} satisfies Meta<typeof PasswordUpdateForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const AppInitiated: Story = {
  args: { formAction: '#login-actions/required-action', onSubmit: undefined, actions: [{ label: 'Cancel', name: 'cancel-aia', value: 'true' }] },
};
export const NoPolicy: Story = { args: { policy: undefined, logoutOtherSessions: undefined } };
export const Pending: Story = { args: { isPending: true } };
export const Errors: Story = { args: { errors: { password: 'Invalid password: must not be equal to any of the last 3 passwords.', passwordConfirm: 'Passwords do not match.' } } };
export const LongText: Story = {
  args: {
    labels: {
      newPassword: 'Choose a new password that you have not used for this account before',
      logoutOtherSessions: 'Sign out from every other device and browser where this account is currently signed in',
    },
    errors: { password: 'Invalid password: the password must contain at least twelve characters, one digit, one uppercase letter and one special character.' },
  },
};
// The kit i18n and RTL contract (docs/i18n.md): the product's Arabic catalog through I18nProvider, mirrored right to left.
export const ArabicRtl: Story = {
  decorators: [
    (Story) => (
      <I18nProvider
        locale="ar"
        messages={{
          'passwordUpdateForm.newPassword': 'كلمة المرور الجديدة',
          'passwordUpdateForm.confirmPassword': 'تأكيد كلمة المرور',
          'passwordUpdateForm.policyHeading': 'متطلبات كلمة المرور',
          'passwordUpdateForm.policyLength': '{count} أحرف على الأقل',
          'passwordUpdateForm.policyDigits': '{count} أرقام على الأقل',
          'passwordUpdateForm.policyUpperCase': '{count} أحرف كبيرة على الأقل',
          'passwordUpdateForm.policySpecialChars': '{count} رموز خاصة على الأقل',
          'passwordUpdateForm.policyNotUsername': 'لا تطابق اسم المستخدم',
          'passwordUpdateForm.policyMet': 'مستوفى',
          'passwordUpdateForm.policyUnmet': 'غير مستوفى',
          'passwordUpdateForm.logoutOtherSessions': 'تسجيل الخروج من الأجهزة الأخرى',
          'passwordUpdateForm.submit': 'حفظ كلمة المرور',
          'field.required': 'مطلوب',
        }}
      >
        <Story />
      </I18nProvider>
    ),
  ],
};
