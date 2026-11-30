import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { I18nProvider } from '../i18n';
import { Tabs } from './Tabs';

const items = [
  { id: 'runs', label: 'Runs', content: <p>Forty runs in the last hour.</p> },
  { id: 'logs', label: 'Logs', content: <p>Log lines of the selected run.</p> },
  { id: 'settings', label: 'Settings', content: <p>Retention and alerts.</p> },
];

const meta = { title: 'Navigation/Tabs', component: Tabs, args: { label: 'Run views', value: 'runs', onChange: () => {}, items } } satisfies Meta<typeof Tabs>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => {
    const [value, setValue] = useState(args.value);
    return <Tabs {...args} value={value} onChange={setValue} />;
  },
};
export const Disabled: Story = { args: { isDisabled: true } };
export const DisabledTab: Story = { args: { items: [...items.slice(0, 2), { id: 'old', label: 'Archived', disabled: true, content: <p>Old runs.</p> }] } };
export const ReadOnly: Story = { args: { readOnlyReason: 'Views are locked while a review is open.' } };
export const LongText: Story = {
  args: {
    items: [
      { id: 'runs', label: 'Runs that finished in the last hour across every runner pool', content: <p>Runs.</p> },
      { id: 'logs', label: 'Logs', content: <p>Logs.</p> },
    ],
  },
};
export const ArabicRtl: Story = {
  args: {
    label: 'عروض التشغيل',
    items: [
      { id: 'runs', label: 'التشغيلات', content: <p>أربعون تشغيلا في الساعة الأخيرة.</p> },
      { id: 'logs', label: 'السجلات', content: <p>سجل التشغيل المحدد.</p> },
    ],
  },
  decorators: [
    (Story) => (
      <I18nProvider locale="ar">
        <Story />
      </I18nProvider>
    ),
  ],
};
