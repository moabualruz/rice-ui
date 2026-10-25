import type { Meta, StoryObj } from '@storybook/react-vite';

import { PagedVirtualQueryDemo } from './PagedVirtualQueryDemo';

const meta = {
  title: 'Data/Paged virtual query',
  component: PagedVirtualQueryDemo,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof PagedVirtualQueryDemo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
