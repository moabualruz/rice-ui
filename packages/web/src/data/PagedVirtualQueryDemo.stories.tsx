import type { Meta, StoryObj } from '@storybook/react-vite';

import { PagedVirtualQueryDemo } from './PagedVirtualQueryDemo';

const meta = {
  title: 'Data/Paged virtual query',
  component: PagedVirtualQueryDemo,
  args: {
    labels: {
      filter: 'Filter assets',
      listLabel: 'Synthetic paged asset inventory',
      create: 'Create asset',
      update: 'Update first asset',
      delete: 'Delete first asset',
      revoke: 'Revoke session',
      switchSession: 'Switch session',
      polling: 'Polling assets every 500 ms',
      refreshSse: 'Refresh assets by SSE',
      sessionState: (principal, state) => `${principal}: ${state}`,
      summary: (rowCount, pageCount) => `${rowCount} rows from ${pageCount} retained pages`,
    },
  },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof PagedVirtualQueryDemo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
