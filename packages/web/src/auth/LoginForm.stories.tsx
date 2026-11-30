import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n';
import { LoginForm } from './LoginForm';

const meta = {
  title: 'Auth/LoginForm',
  component: LoginForm,
  args: { identifier: 'usernameOrEmail', password: true, rememberMe: true, resetPassword: { label: 'Forgot password?', href: '#reset' }, onSubmit: () => {} },
} satisfies Meta<typeof LoginForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const EmailOnly: Story = { args: { identifier: 'email', password: false, rememberMe: undefined, resetPassword: undefined } };
export const PasswordPage: Story = { args: { identifier: 'none', rememberMe: undefined } };
export const PostsToKeycloak: Story = {
  args: { formAction: '#login-actions/authenticate', hiddenFields: { credentialId: '' }, rememberMe: 'checked', defaultUsername: 'ada', onSubmit: undefined },
};
export const ButtonOnly: Story = { args: { identifier: 'none', password: false, rememberMe: undefined, resetPassword: undefined } };
export const Pending: Story = { args: { isPending: true, defaultUsername: 'ada' } };
export const Errors: Story = { args: { defaultUsername: 'ada', errors: { username: 'Invalid username or password.', password: 'Invalid username or password.' } } };
export const LongText: Story = {
  args: {
    defaultUsername: 'a.very.long.username.that.does.not.fit@example.organization.com',
    errors: { username: 'This account has been temporarily disabled after too many failed sign in attempts; contact your administrator.' },
    labels: {
      usernameOrEmail: 'Your organization username or the email address registered for your account',
      rememberMe: 'Keep me signed in on this device for the next thirty days',
    },
  },
};
// The kit i18n and RTL contract (docs/i18n.md): the product's Arabic catalog through I18nProvider, mirrored right to left.
export const ArabicRtl: Story = {
  args: { resetPassword: { label: 'هل نسيت كلمة المرور؟', href: '#reset' } },
  decorators: [
    (Story) => (
      <I18nProvider
        locale="ar"
        messages={{
          'loginForm.usernameOrEmail': 'اسم المستخدم أو البريد الإلكتروني',
          'loginForm.password': 'كلمة المرور',
          'loginForm.rememberMe': 'تذكرني',
          'loginForm.submit': 'تسجيل الدخول',
          'loginForm.submitting': 'جار تسجيل الدخول',
        }}
      >
        <Story />
      </I18nProvider>
    ),
  ],
};
