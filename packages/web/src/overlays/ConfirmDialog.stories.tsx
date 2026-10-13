import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { ActionButton } from '../aria/ActionButton';
import { ConfirmDialog } from './ConfirmDialog';

const impact = (
  <ul style={{ margin: 0, paddingInlineStart: 18 }}>
    <li>3 derived indexes</li>
    <li>12 linked bindings in other products</li>
    <li>the lineage records of 2 builds</li>
  </ul>
);

const meta = {
  title: 'Overlays/ConfirmDialog',
  component: ConfirmDialog,
  args: {
    trigger: <ActionButton variant="danger">Delete generation</ActionButton>,
    title: 'Delete generation 42',
    children: 'This removes the generation and cannot be undone.',
    onConfirm: () => {},
    destructive: true,
    preview: impact,
  },
} satisfies Meta<typeof ConfirmDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};
export const AsyncParent: Story = {
  render: (args) => {
    const [count, setCount] = useState(0);
    const [revision, setRevision] = useState(0);
    return (
      <>
        <output aria-label="Confirmations">{count}</output>
        <output aria-label="Revision">{revision}</output>
        <ConfirmDialog
          {...args}
          trigger={<ActionButton key={revision}>Delete generation</ActionButton>}
          onOpenChange={(open) => {
            if (open) setRevision((value) => value + 1);
          }}
          onConfirm={async () => {
            setCount((value) => value + 1);
            await new Promise((resolve) => setTimeout(resolve, 50));
            setRevision((value) => value + 1);
          }}
        />
      </>
    );
  },
};
export const Controlled: Story = {
  render: (args) => {
    const [open, setOpen] = useState(false);
    const [count, setCount] = useState(0);
    return (
      <>
        <output aria-label="Confirmations">{count}</output>
        <ConfirmDialog {...args} isOpen={open} onOpenChange={setOpen} onConfirm={() => setCount((value) => value + 1)} />
      </>
    );
  },
};
export const Open: Story = { args: { defaultOpen: true } };
export const TypedConfirmation: Story = { args: { defaultOpen: true, confirmText: 'gen-42' } };
export const NonDestructive: Story = {
  args: { defaultOpen: true, destructive: false, title: 'Publish the report', children: 'The report becomes visible to every project member.', preview: undefined },
};
export const DisabledTrigger: Story = { args: { trigger: <ActionButton isDisabled>Delete generation</ActionButton> } };
export const LongText: Story = {
  args: {
    defaultOpen: true,
    title: 'Delete every generation that was built from the removed source and still has linked bindings in other products',
    children: 'The generations below are removed together with their derived indexes and lineage records. '.repeat(20),
  },
};
export const Dense: Story = {
  args: {
    defaultOpen: true,
    preview: (
      <ul style={{ margin: 0, paddingInline: 18 }}>
        {Array.from({ length: 60 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a static demo list
          <li key={i}>{`generation-${i + 1}`}</li>
        ))}
      </ul>
    ),
  },
};

// Carriers for the competitive rows (the products supply the words; these show the same component in each job).
export const RetentionPreview: Story = {
  args: {
    defaultOpen: true,
    trigger: <ActionButton variant="danger">Apply retention</ActionButton>,
    title: 'Apply the 30 day retention window',
    children: 'Audit events older than 30 days are removed. Exports made before now keep their copy.',
    preview: (
      <dl style={{ margin: 0 }}>
        <dt>Events removed</dt>
        <dd>1204 of 5310</dd>
        <dt>Oldest kept</dt>
        <dd>2026-09-12 00:00 UTC</dd>
      </dl>
    ),
    confirmText: 'apply',
  },
};
export const RestoreConfirm: Story = {
  args: {
    defaultOpen: true,
    trigger: <ActionButton>Restore</ActionButton>,
    title: 'Restore generation 41',
    children: 'The current generation is kept as generation 43 and can be restored again.',
    destructive: false,
    preview: <p style={{ margin: 0 }}>Restores 3 indexes and 12 bindings.</p>,
  },
};
export const ApprovalRequest: Story = {
  args: {
    defaultOpen: true,
    trigger: <ActionButton>Review request</ActionButton>,
    title: 'Approve the access request',
    children: 'Build agent 7 asks for write access to the release channel for 4 hours.',
    destructive: false,
    labels: { confirm: 'Approve', cancel: 'Reject' },
    preview: <p style={{ margin: 0 }}>Requested by build-agent-7, owner Mo.</p>,
  },
};
