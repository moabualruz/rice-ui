import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n';
import { LocaleSwitcher } from './LocaleSwitcher';

const meta = {
  title: 'Auth/LocaleSwitcher',
  component: LocaleSwitcher,
  args: {
    locales: [
      { tag: 'en', label: 'English' },
      { tag: 'de', label: 'Deutsch' },
      { tag: 'fr', label: 'Français' },
      { tag: 'ar', label: 'العربية' },
    ],
    current: 'en',
    onSelect: () => {},
  },
} satisfies Meta<typeof LocaleSwitcher>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const SingleLocale: Story = { args: { locales: [{ tag: 'en', label: 'English' }] } };
export const LongNames: Story = {
  args: {
    locales: [
      { tag: 'en', label: 'English (United Kingdom of Great Britain and Northern Ireland)' },
      { tag: 'pt-BR', label: 'Português (Brasil)' },
    ],
  },
};
export const Dense: Story = {
  args: {
    locales: ['en', 'de', 'fr', 'es', 'it', 'nl', 'pt', 'pl', 'cs', 'sv', 'da', 'fi', 'nb', 'tr', 'ru', 'uk', 'ja', 'zh', 'ko', 'ar', 'fa', 'he'].map((tag) => ({
      tag,
      label: tag.toUpperCase(),
    })),
  },
};
// The kit i18n and RTL contract (docs/i18n.md): the product's Arabic catalog through I18nProvider, mirrored right to left.
export const ArabicRtl: Story = {
  args: { current: 'ar' },
  decorators: [
    (Story) => (
      <I18nProvider locale="ar" messages={{ 'localeSwitcher.label': 'اللغة' }}>
        <Story />
      </I18nProvider>
    ),
  ],
};
