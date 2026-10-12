import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { type RailGroup, RailNav } from './Rail';

const groups: RailGroup[] = [
  {
    id: 'work',
    title: 'Work',
    items: [
      { id: 'frontier', label: 'Frontier', icon: 'i-graph', count: 12 },
      { id: 'items', label: 'Items', icon: 'i-open', count: 340 },
      { id: 'reports', label: 'Reports', icon: 'i-check' },
    ],
  },
  {
    id: 'admin',
    title: 'Admin',
    items: [
      { id: 'access', label: 'Access' },
      { id: 'sources', label: 'Sources' },
    ],
  },
];

function Demo({ items = groups }: { items?: RailGroup[] }) {
  const [page, setPage] = useState('items');
  return (
    <div style={{ width: 'min(300px, 100%)' }}>
      <RailNav groups={items} currentId={page} onNavigate={setPage} />
    </div>
  );
}

const meta = { title: 'Shell/RailNav', component: Demo, parameters: { layout: 'padded' } } satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const LongText: Story = {
  args: {
    items: [
      {
        id: 'g',
        title: 'A group with a title that is long enough to wrap in a narrow rail',
        items: [{ id: 'x', label: 'A destination with a very long name that must truncate and not push the count off', count: 1204 }],
      },
    ],
  },
};
export const Dense: Story = { args: { items: [{ id: 'g', title: 'Many', items: Array.from({ length: 40 }, (_, i) => ({ id: `d${i}`, label: `Destination ${i + 1}` })) }] } };
