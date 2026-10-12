import type { Meta, StoryObj } from '@storybook/react-vite';

import { ActionButton } from '../aria/ActionButton';
import { Drawer } from './Drawer';

const meta = {
  title: 'Overlays/Drawer',
  component: Drawer,
  args: {
    trigger: <ActionButton>Open details</ActionButton>,
    title: 'Run 4821',
    children: 'Started by the nightly schedule. Three jobs ran; one is still queued.',
    footer: (close: () => void) => <ActionButton onPress={close}>Done</ActionButton>,
  },
} satisfies Meta<typeof Drawer>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};
export const Open: Story = { args: { defaultOpen: true } };
export const StartSide: Story = { args: { defaultOpen: true, side: 'start' } };
export const DisabledTrigger: Story = { args: { trigger: <ActionButton isDisabled>Open details</ActionButton> } };
export const LongText: Story = {
  args: {
    defaultOpen: true,
    title: 'Run 4821 of the release candidate for every connected repository and linked branch in the workspace',
    children: 'The jobs below ran together with their derived indexes and lineage records. '.repeat(40),
  },
};
export const Dense: Story = {
  args: {
    defaultOpen: true,
    children: (
      <ul>
        {Array.from({ length: 80 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a static demo list
          <li key={i}>{`job-${i + 1}`}</li>
        ))}
      </ul>
    ),
  },
};
