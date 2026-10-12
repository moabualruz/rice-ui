import type { Meta, StoryObj } from '@storybook/react-vite';

import { ActionButton } from './ActionButton';
import { Dialog } from './Dialog';

const meta = {
  title: 'Aria/Dialog',
  component: Dialog,
  args: { trigger: <ActionButton>Open dialog</ActionButton>, title: 'Delete the item', children: 'This removes the item and its history. It cannot be undone.' },
} satisfies Meta<typeof Dialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};
export const Open: Story = { args: { defaultOpen: true } };
export const Confirm: Story = {
  args: {
    defaultOpen: true,
    role: 'alertdialog',
    actions: (close) => (
      <>
        <ActionButton onPress={close}>Cancel</ActionButton>
        <ActionButton variant="danger" onPress={close}>
          Delete
        </ActionButton>
      </>
    ),
  },
};
