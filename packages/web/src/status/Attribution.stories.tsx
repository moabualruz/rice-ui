import type { Meta, StoryObj } from '@storybook/react-vite';

import { Attribution } from './Attribution';

const meta = {
  title: 'Status/Attribution',
  component: Attribution,
  args: { owner: { name: 'Mo', kind: 'human' }, delegate: { name: 'build-agent-7', kind: 'agent' } },
} satisfies Meta<typeof Attribution>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const ActedDirectly: Story = { args: { delegate: null } };
export const DelegateNotReported: Story = { args: { delegate: undefined } };
export const NoOwner: Story = { args: { owner: null } };
export const LongNames: Story = {
  args: {
    owner: { name: 'Platform reliability and release engineering on-call rotation for the northern region', kind: 'team' },
    delegate: { name: 'release-orchestrator-agent-with-a-very-long-service-identity', kind: 'agent' },
  },
};
