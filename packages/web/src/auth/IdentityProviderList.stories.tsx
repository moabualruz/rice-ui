import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n';
import { IdentityProviderList } from './IdentityProviderList';

const meta = {
  title: 'Auth/IdentityProviderList',
  component: IdentityProviderList,
  args: {
    providers: [
      { alias: 'google', displayName: 'Google', href: '#broker/google' },
      { alias: 'github', displayName: 'GitHub', href: '#broker/github' },
      { alias: 'corp', displayName: 'Corporate directory', href: '#broker/corp' },
    ],
  },
} satisfies Meta<typeof IdentityProviderList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const InApp: Story = {
  args: {
    providers: [
      { alias: 'google', displayName: 'Google' },
      { alias: 'github', displayName: 'GitHub' },
    ],
    onSelect: () => {},
  },
};
export const Disabled: Story = { args: { isDisabled: true } };
export const Empty: Story = { args: { providers: [] } };
export const LongNames: Story = {
  args: {
    providers: [
      { alias: 'saml', displayName: 'The Regional Health Authority Single Sign On Service for Clinical Staff', href: '#broker/saml' },
      { alias: 'oidc', displayName: 'Partnerorganisationsanmeldungsdienstverzeichnis', href: '#broker/oidc' },
    ],
  },
};
export const Dense: Story = {
  args: { providers: Array.from({ length: 12 }, (_, i) => ({ alias: `idp${i}`, displayName: `Provider ${i + 1}`, href: `#broker/idp${i}` })) },
};
// The kit i18n and RTL contract (docs/i18n.md): the product's Arabic catalog through I18nProvider, mirrored right to left.
export const ArabicRtl: Story = {
  decorators: [
    (Story) => (
      <I18nProvider locale="ar" messages={{ 'identityProviders.heading': 'أو سجل الدخول باستخدام', 'identityProviders.continueWith': 'تسجيل الدخول باستخدام {provider}' }}>
        <Story />
      </I18nProvider>
    ),
  ],
};
