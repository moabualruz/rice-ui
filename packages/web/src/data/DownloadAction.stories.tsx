import type { Meta, StoryObj } from '@storybook/react-vite';

import { DownloadAction } from './states';

const meta = {
  title: 'Data/DownloadAction',
  component: DownloadAction,
  args: { children: 'Download audit export', href: '/exports/audit.csv', filename: 'audit.csv', info: { format: 'csv', bytes: 2048, rows: 1204 } },
} satisfies Meta<typeof DownloadAction>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const OnDemand: Story = { args: { href: undefined, filename: undefined, onDownload: () => {} } };
export const Preparing: Story = { args: { href: undefined, filename: undefined, onDownload: () => {}, state: 'preparing' } };
export const Failed: Story = { args: { href: undefined, filename: undefined, onDownload: () => {}, state: 'failed' } };
export const LongText: Story = { args: { children: 'Download the complete audit export of every connected repository and every linked branch in the workspace' } };
