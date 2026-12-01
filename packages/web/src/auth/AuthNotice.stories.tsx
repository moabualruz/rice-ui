import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n';
import { AuthNotice } from './AuthNotice';

const meta = {
  title: 'Auth/AuthNotice',
  component: AuthNotice,
  args: {
    paragraphs: ['You need to verify your email address to activate your account.', 'An email with instructions has been sent to your address.'],
    actions: [{ label: 'Resend the email', href: '#resend' }],
  },
} satisfies Meta<typeof AuthNotice>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const RequiredActions: Story = {
  args: {
    tone: 'info',
    paragraphs: ['Your administrator asks you to complete these steps:'],
    items: ['Verify email', 'Update password', 'Set up an authenticator application'],
    actions: [{ label: 'Continue', href: '#continue', variant: 'primary' }],
  },
};
export const LogoutConfirm: Story = {
  args: {
    paragraphs: ['Do you want to sign out?'],
    formAction: '#logout',
    hiddenFields: { session_code: 'abc' },
    actions: [{ label: 'Sign out', name: 'confirmLogout', value: 'true', variant: 'primary' }],
  },
};
export const Expired: Story = {
  args: {
    tone: 'warning',
    paragraphs: ['This page has expired.'],
    actions: [
      { label: 'Restart sign in', href: '#restart', variant: 'primary' },
      { label: 'Continue', href: '#continue' },
    ],
  },
};
export const ErrorPage: Story = { args: { tone: 'error', paragraphs: ['Invalid username or password.'], actions: [{ label: 'Back to application', href: '#back' }] } };
export const NoActions: Story = { args: { tone: 'success', paragraphs: ['Your account has been updated.'], actions: [] } };
export const LongText: Story = {
  args: {
    paragraphs: [
      'Terms and conditions\nPlease read the following terms carefully before continuing. They describe how the service may be used, how your information is processed and stored, and what happens when the terms change. A very long unbroken word follows: Donaudampfschifffahrtsgesellschaftskapitaensmuetzenabzeichen.',
      'By accepting you confirm that you have read and understood every part of these terms, including the sections on data retention, account suspension and dispute resolution.',
    ],
    actions: [
      { label: 'Accept', name: 'accept', value: 'accept', variant: 'primary' },
      { label: 'Decline', name: 'cancel', value: 'cancel' },
    ],
    formAction: '#terms',
  },
};
export const Dense: Story = {
  args: {
    paragraphs: ['The application requests access to:'],
    items: Array.from({ length: 12 }, (_, i) => `Scope ${i + 1}: read and write your profile details`),
    actions: [
      { label: 'Yes', name: 'accept', value: 'yes', variant: 'primary' },
      { label: 'No', name: 'cancel', value: 'no' },
    ],
    formAction: '#grant',
  },
};
// The kit i18n and RTL contract (docs/i18n.md): the product passes translated text; the layout mirrors right to left.
export const ArabicRtl: Story = {
  args: {
    tone: 'info',
    paragraphs: ['يجب عليك تأكيد عنوان بريدك الإلكتروني لتفعيل حسابك.'],
    items: ['تأكيد البريد الإلكتروني'],
    actions: [{ label: 'إعادة إرسال الرسالة', href: '#resend' }],
  },
  decorators: [
    (Story) => (
      <I18nProvider locale="ar">
        <Story />
      </I18nProvider>
    ),
  ],
};
