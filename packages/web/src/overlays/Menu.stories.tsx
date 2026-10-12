import type { Meta, StoryObj } from '@storybook/react-vite';

import { ActionButton } from '../aria/ActionButton';
import { Menu } from './Menu';

const meta = {
  title: 'Overlays/Menu',
  component: Menu,
  args: {
    trigger: <ActionButton>Actions</ActionButton>,
    onAction: () => {},
    sections: [
      {
        id: 'main',
        items: [
          { id: 'open', label: 'Open', shortcut: 'O' },
          { id: 'copy', label: 'Copy link' },
          { id: 'export', label: 'Export audit', isDisabled: true },
        ],
      },
      { id: 'danger', title: 'Danger zone', items: [{ id: 'delete', label: 'Delete run', tone: 'danger' }] },
    ],
  },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Menu>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};
export const Open: Story = { args: { defaultOpen: true } };
export const DisabledTrigger: Story = { args: { trigger: <ActionButton isDisabled>Actions</ActionButton> } };
export const LongText: Story = {
  args: {
    defaultOpen: true,
    sections: [{ id: 'a', items: [{ id: 'long', label: 'Re-run every failed job of the release candidate on every connected repository and linked branch' }] }],
  },
};
export const Dense: Story = {
  args: {
    defaultOpen: true,
    sections: [{ id: 'a', items: Array.from({ length: 40 }, (_, i) => ({ id: `i${i}`, label: `Command ${i + 1}` })) }],
  },
};
