import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { Seg } from './kit';

type Filter = 'all' | 'open' | 'blocked' | 'done';
const options: { value: Filter; label: string; count?: number }[] = [
  { value: 'all', label: 'All', count: 42 },
  { value: 'open', label: 'Open', count: 17 },
  { value: 'blocked', label: 'Blocked', count: 3 },
  { value: 'done', label: 'Done', count: 22 },
];

function Controlled({ items, label }: { items: { value: Filter; label: string; count?: number }[]; label: string }) {
  const [value, setValue] = useState<Filter>('all');
  return <Seg label={label} options={items} value={value} onChange={setValue} />;
}

const meta = { title: 'Kit/Seg', component: Seg<Filter>, args: { label: 'Task filter', options, value: 'all', onChange: () => undefined } } satisfies Meta<typeof Seg<Filter>>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { render: () => <Controlled label="Task filter" items={options} /> };
export const LongLabels: Story = {
  render: () => <Controlled label="Task filter" items={options.map((o) => ({ ...o, label: `${o.label} tasks assigned to any agent in this workspace` }))} />,
};
export const Dense: Story = {
  render: () => (
    <Controlled label="Task filter" items={[...options, ...Array.from({ length: 8 }, (_, i) => ({ value: `x${i}` as Filter, label: `Lane ${i + 1}`, count: i * 7 }))]} />
  ),
};
