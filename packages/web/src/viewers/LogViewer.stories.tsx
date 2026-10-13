import type { Meta, StoryObj } from '@storybook/react-vite';

import { LogViewer } from './LogViewer';
import { HOSTILE_LOG, LOG_LINES, manyLines } from './samples';

const meta = {
  title: 'Viewers/LogViewer',
  component: LogViewer,
  parameters: { layout: 'padded' },
  args: { label: 'Build log, job 4471', lines: LOG_LINES, height: 260 },
} satisfies Meta<typeof LogViewer>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Paused: Story = { args: { defaultFollow: false } };
export const Searching: Story = { args: { defaultQuery: 'ok', defaultFollow: false } };
export const WithAnchor: Story = { args: { anchor: 'L6-L7', defaultFollow: false, onAnchor: () => {} } };
export const ErrorLines: Story = { args: { isError: (i: number) => i === 5 || i === 6, defaultFollow: false } };
export const Announcing: Story = { args: { defaultAnnounce: true } };
export const NoLines: Story = { args: { lines: [] } };
export const LongText: Story = {
  args: {
    label: 'The build log of the integration job for every repository in the workspace, retried twice',
    lines: [`${'a_very_long_unbroken_token_'.repeat(30)}`, ...LOG_LINES],
    maxLineChars: 500,
    defaultFollow: false,
  },
};
export const Dense: Story = { args: { lines: manyLines(10_000), height: 320, defaultFollow: false } };
export const Adversarial: Story = { args: { label: 'Hostile log', lines: HOSTILE_LOG, maxLineChars: 300, defaultFollow: false } };
