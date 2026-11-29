import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n';
import { Avatar } from './Avatar';

const meta = { title: 'Kit/Avatar', component: Avatar, args: { name: 'Ada Lovelace', label: 'Ada Lovelace' } } satisfies Meta<typeof Avatar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NoName: Story = { args: { name: null, label: 'Signed-in user' } };
export const Sizes: Story = {
  render: (args) => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
      {[24, 32, 40, 64, 120].map((size) => (
        <Avatar key={size} {...args} size={size} />
      ))}
    </div>
  ),
};
export const LongText: Story = { args: { name: 'Maria Anna Sophia Cecilia Kalogeropoulou', label: 'Maria Anna Sophia Cecilia Kalogeropoulou' } };
export const ArabicRtl: Story = {
  args: { name: 'محمد علي', label: 'محمد علي' },
  decorators: [
    (Story) => (
      <I18nProvider locale="ar">
        <Story />
      </I18nProvider>
    ),
  ],
};
