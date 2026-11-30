import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { I18nProvider } from '../i18n';
import { PageNavigation } from './PageNavigation';

const views = [
  { id: 'runs', label: 'Runs' },
  { id: 'logs', label: 'Logs' },
  { id: 'alerts', label: 'Alerts' },
];

const meta = { title: 'Page/PageNavigation', component: PageNavigation, args: { label: 'Run views', value: 'runs', views, onChange: () => {} } } satisfies Meta<
  typeof PageNavigation
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => {
    const [value, setValue] = useState(args.value);
    return <PageNavigation {...args} value={value} onChange={setValue} />;
  },
};
export const LongText: Story = { args: { views: [{ id: 'runs', label: 'Runs that finished in the last hour across every runner pool' }, ...views.slice(1)] } };
export const Compact: Story = {
  decorators: [
    (Story) => (
      <div data-density="compact">
        <Story />
      </div>
    ),
  ],
};
export const ArabicRtl: Story = {
  args: {
    label: 'عروض التشغيل',
    views: [
      { id: 'runs', label: 'التشغيلات' },
      { id: 'logs', label: 'السجلات' },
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
