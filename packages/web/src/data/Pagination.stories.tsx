import { pageWindow } from '@moabualruz/rice-ui-core/data';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { Pagination } from './Pagination';

const meta = {
  title: 'Data/Pagination',
  component: Pagination,
  args: { window: pageWindow({ page: 2, pageSize: 50, total: { state: 'observed', value: 120 }, loaded: 50 }), onPrevious: () => {}, onNext: () => {} },
} satisfies Meta<typeof Pagination>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const FirstPage: Story = { args: { window: pageWindow({ page: 1, pageSize: 50, total: { state: 'observed', value: 120 }, loaded: 50 }) } };
export const LastPage: Story = { args: { window: pageWindow({ page: 3, pageSize: 50, total: { state: 'observed', value: 120 }, loaded: 20 }) } };
export const UnknownTotal: Story = { args: { window: pageWindow({ page: 2, pageSize: 50, total: { state: 'unavailable' }, loaded: 50 }) } };
export const Loading: Story = { args: { isLoading: true } };
export const NoRows: Story = { args: { window: pageWindow({ page: 1, pageSize: 50, total: { state: 'observed', value: 0 }, loaded: 0 }) } };
