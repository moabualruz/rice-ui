import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { ActionButton } from './ActionButton';

const meta = { title: 'Aria/ActionButton', component: ActionButton, args: { children: 'Save changes' } } satisfies Meta<typeof ActionButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Primary: Story = { args: { variant: 'primary' } };
export const Ghost: Story = { args: { variant: 'ghost' } };
export const Danger: Story = { args: { variant: 'danger', children: 'Delete' } };
export const Small: Story = { args: { small: true } };
export const Disabled: Story = { args: { isDisabled: true } };
export const Pending: Story = { args: { isPending: true, children: 'Saving' } };
export const LongLabel: Story = { args: { children: 'Release the claim and return this task to the open frontier for every agent' } };

function SequenceDemo() {
  const [count, setCount] = useState(0);
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <ActionButton onPress={() => setCount((c) => c + 1)}>First</ActionButton>
      <ActionButton isDisabled>Skipped</ActionButton>
      <ActionButton variant="primary" onPress={() => setCount((c) => c + 1)}>
        Second
      </ActionButton>
      <ActionButton variant="ghost" onPress={() => setCount((c) => c + 1)}>
        Third
      </ActionButton>
      <output aria-label="Activations">{count}</output>
    </div>
  );
}

// Sequence is the keyboard-spec fixture: Tab order across three buttons with a disabled one between them,
// and a visible count of activations.
export const Sequence: Story = { render: () => <SequenceDemo /> };
