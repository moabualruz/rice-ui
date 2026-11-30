import type { Meta, StoryObj } from '@storybook/react-vite';

import { Avatar } from './Avatar';

// A generated picture, so the catalog loads no external asset.
const picture = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#5b7"/></svg>')}`;

const meta = { title: 'Kit/Avatar', component: Avatar, args: { name: 'Ada Lovelace' } } satisfies Meta<typeof Avatar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Picture: Story = { args: { src: picture } };
export const BrokenPicture: Story = { args: { src: 'data:image/png;base64,broken' } };
export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <Avatar name="Ada Lovelace" size="sm" />
      <Avatar name="Ada Lovelace" size="md" />
      <Avatar name="Ada Lovelace" size="lg" />
    </div>
  ),
};
export const Empty: Story = { args: { name: '' } };
export const LongText: Story = { args: { name: 'Grace Brewster Murray Hopper of the Operations and Platform Reliability Group' } };
export const Dense: Story = {
  render: () => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
      {Array.from({ length: 24 }, (_, i) => `Member ${i + 1}`).map((name) => (
        <Avatar key={name} name={name} size="sm" />
      ))}
    </div>
  ),
};
