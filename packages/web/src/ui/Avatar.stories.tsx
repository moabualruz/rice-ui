import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n';
import { Avatar } from './Avatar';

// A generated picture, so the catalog loads no external asset.
const picture = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#5b7"/></svg>')}`;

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

export const Picture: Story = { args: { src: picture } };
export const BrokenPicture: Story = { args: { src: 'data:image/png;base64,broken' } };
export const Empty: Story = { args: { name: '' } };
