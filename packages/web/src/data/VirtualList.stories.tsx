import type { Meta, StoryObj } from '@storybook/react-vite';

import { VirtualList } from './VirtualList';

const items = Array.from({ length: 10_000 }, (_, index) => ({ id: `asset-${index}`, name: `Synthetic asset ${index + 1}`, detail: `Dataset row ${index + 1}` }));
const meta = {
  title: 'Data/VirtualList',
  component: VirtualList,
  args: {
    items,
    accessibilityLabel: 'Synthetic assets',
    getItemKey: (item: (typeof items)[number]) => item.id,
    renderItem: (item: (typeof items)[number]) => (
      <div style={{ minHeight: 48, padding: 12, borderBottom: '1px solid currentColor' }}>
        <strong>{item.name}</strong> - {item.detail}
      </div>
    ),
    estimateSize: 48,
    overscan: 5,
  },
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof VirtualList<(typeof items)[number]>>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Disabled: Story = { args: { items: [] } };
export const Loading: Story = { args: { items: Array.from({ length: 12 }, (_, i) => ({ id: `loading-${i}`, name: 'Loading', detail: '' })) } };
export const Empty: Story = { args: { items: [] } };
export const ErrorState: Story = { args: { items: [{ id: 'error', name: 'The list could not be loaded', detail: 'Try again' }] } };
export const LongText: Story = {
  args: {
    items: [{ id: 'long', name: 'An asset with a deliberately long name that wraps across a narrow viewport', detail: 'Long descriptions remain readable in a virtual row.' }],
  },
};
export const Dense: Story = { args: { items: items.slice(0, 10_000), estimateSize: 28, overscan: 8 } };
