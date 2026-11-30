import type { Meta, StoryObj } from '@storybook/react-vite';

import { Badge } from '../ui/kit';
import { type TabItem, Tabs } from './Tabs';

const items: TabItem[] = [
  { id: 'overview', label: 'Overview', content: 'Requests, errors and spend for the last day.' },
  { id: 'keys', label: 'Keys', content: 'The keys issued to this team.', addon: <Badge>3</Badge> },
  { id: 'limits', label: 'Limits', content: 'Rate and spend limits.' },
  { id: 'audit', label: 'Audit', content: 'Who changed what.', isDisabled: true },
];

const meta = { title: 'Layout/Tabs', component: Tabs, args: { label: 'Team sections', items }, parameters: { layout: 'padded' } } satisfies Meta<typeof Tabs>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Vertical: Story = { args: { orientation: 'vertical' } };
export const ManualActivation: Story = { args: { keyboardActivation: 'manual', defaultSelectedKey: 'keys' } };
export const Disabled: Story = { args: { isDisabled: true } };
export const LongText: Story = {
  args: {
    items: items.map((item) => ({ ...item, label: `${item.id} settings for every member of the organization`, content: 'Long panel text. '.repeat(40) })),
  },
};
export const Dense: Story = {
  args: { items: Array.from({ length: 14 }, (_, i) => ({ id: `t${i}`, label: `Tab ${i + 1}`, content: `Panel ${i + 1}` })) },
};
