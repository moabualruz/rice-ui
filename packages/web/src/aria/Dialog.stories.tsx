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
export const DisabledTrigger: Story = { args: { trigger: <ActionButton isDisabled>Open dialog</ActionButton> } };
export const LongText: Story = {
  args: {
    defaultOpen: true,
    title: 'Retire every generation that was built from the deleted source and still has linked bindings in other products',
    children: 'The generations below are removed together with their derived indexes and their lineage records. '.repeat(40),
  },
};
export const Dense: Story = {
  args: {
    defaultOpen: true,
    title: 'Impact of the change',
    children: (
      <ul>
        {Array.from({ length: 60 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a static demo list
          <li key={i}>{`generation-${i + 1}`}</li>
        ))}
      </ul>
    ),
  },
};
