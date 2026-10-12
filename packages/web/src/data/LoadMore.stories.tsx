import type { Meta, StoryObj } from '@storybook/react-vite';

import { LoadMore } from './Pagination';

const meta = { title: 'Data/LoadMore', component: LoadMore, args: { hasMore: true, onLoadMore: () => {}, summary: '50 of 4213 loaded' } } satisfies Meta<typeof LoadMore>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Loading: Story = { args: { isLoading: true } };
export const ErrorState: Story = { args: { error: 'The next page could not be loaded.' } };
export const AllLoaded: Story = { args: { hasMore: false, summary: '4213 of 4213 loaded' } };
export const LongText: Story = {
  args: {
    summary: 'The first 50 results of the complete list for every connected repository and linked branch are loaded',
    error: 'The next page could not be loaded because the request for the following results timed out.',
  },
};
