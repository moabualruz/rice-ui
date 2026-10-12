import type { Meta, StoryObj } from '@storybook/react-vite';

import { EmptyState } from './states';

const meta = { title: 'Data/EmptyState', component: EmptyState, args: { title: 'No runs yet', children: 'Runs appear when a pipeline starts.' } } satisfies Meta<typeof EmptyState>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Filtered: Story = { args: { filtered: true, onClearFilters: () => {} } };
export const LongText: Story = {
  args: {
    title: 'No runs of the release candidate for any connected repository or linked branch in the workspace yet',
    children: 'Runs appear here as soon as a pipeline of any linked repository starts. '.repeat(4),
  },
};
