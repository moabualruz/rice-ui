import type { Meta, StoryObj } from '@storybook/react-vite';

import { Icon } from './Icon';

const meta = { title: 'Kit/Icon', component: Icon, args: { name: 'i-check' } } satisfies Meta<typeof Icon>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      {[10, 13, 16, 18, 28].map((size) => (
        <Icon key={size} name="i-check" size={size} />
      ))}
    </div>
  ),
};
