import type { Meta, StoryObj } from '@storybook/react-vite';

import { Switch } from './Switch';

const meta = { title: 'Forms/Switch', component: Switch, args: { children: 'Require TLS' } } satisfies Meta<typeof Switch>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const On: Story = { args: { defaultSelected: true } };
export const Disabled: Story = { args: { isDisabled: true, defaultSelected: true } };
export const LongText: Story = { args: { children: 'Refuse every connection that does not present a valid certificate issued by the organization authority '.repeat(2) } };
export const Dense: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 8 }}>
      {Array.from({ length: 12 }, (_, i) => `s${i}`).map((id, i) => (
        <Switch key={id} defaultSelected={i % 2 === 0}>{`Setting ${i + 1}`}</Switch>
      ))}
    </div>
  ),
};
