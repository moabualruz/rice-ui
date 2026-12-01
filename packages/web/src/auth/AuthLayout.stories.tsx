import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n';
import { Button } from '../ui/Button';
import { AuthLayout } from './AuthLayout';
import { LocaleSwitcher } from './LocaleSwitcher';
import { LoginForm } from './LoginForm';

const locales = [
  { tag: 'en', label: 'English' },
  { tag: 'de', label: 'Deutsch' },
  { tag: 'ar', label: 'العربية' },
];

const meta = {
  title: 'Auth/AuthLayout',
  component: AuthLayout,
  args: {
    title: 'Sign in to your account',
    realmName: 'Rice',
    header: <LocaleSwitcher locales={locales} current="en" onSelect={() => {}} />,
    children: <LoginForm identifier="usernameOrEmail" password rememberMe onSubmit={() => {}} />,
    footer: (
      <Button variant="ghost" onPress={() => {}}>
        New user? Register
      </Button>
    ),
  },
} satisfies Meta<typeof AuthLayout>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Minimal: Story = { args: { realmName: undefined, header: undefined, footer: undefined, title: 'Signed out', children: null } };
export const ErrorMessage: Story = { args: { message: { tone: 'error', text: 'Invalid username or password.' } } };
export const InfoMessage: Story = { args: { message: { tone: 'info', text: 'Your password has been updated.' } } };
export const WithUsername: Story = {
  args: {
    title: 'Enter your password',
    attemptedUsername: { username: 'ada.lovelace', restart: { label: 'Restart sign in', href: '#restart' } },
    children: <LoginForm identifier="none" password onSubmit={() => {}} />,
  },
};
export const LongText: Story = {
  args: {
    realmName: 'The Very Long Realm Display Name Of A Large Organization With Many Departments',
    title: 'Sign in to your account to continue to the application portal of the organization',
    message: {
      tone: 'warning',
      text: 'Your account will be locked after two more failed attempts. Contact your administrator if you no longer remember your password or your username.',
    },
    attemptedUsername: { username: 'a.very.long.username.that.does.not.fit.on.one.line@example.organization.com', restart: { label: 'Restart sign in', href: '#restart' } },
  },
};
// The kit i18n and RTL contract (docs/i18n.md): the product's Arabic catalog through I18nProvider, mirrored right to left.
export const ArabicRtl: Story = {
  args: {
    title: 'تسجيل الدخول إلى حسابك',
    realmName: 'رايس',
    header: <LocaleSwitcher locales={locales} current="ar" onSelect={() => {}} />,
    attemptedUsername: { username: 'ada', restart: { label: 'إعادة تسجيل الدخول', href: '#restart' } },
    message: { tone: 'error', text: 'اسم المستخدم أو كلمة المرور غير صحيحة.' },
    children: <LoginForm identifier="none" password onSubmit={() => {}} />,
    footer: undefined,
  },
  decorators: [
    (Story) => (
      <I18nProvider
        locale="ar"
        messages={{
          'authLayout.signingInAs': 'تسجيل الدخول باسم {username}',
          'localeSwitcher.label': 'اللغة',
          'loginForm.password': 'كلمة المرور',
          'loginForm.submit': 'تسجيل الدخول',
          'loginForm.submitting': 'جار تسجيل الدخول',
        }}
      >
        <Story />
      </I18nProvider>
    ),
  ],
};
