import type { Meta, StoryObj } from '@storybook/react-vite';

import { EVENTS, manyEvents } from './samples';
import { Timeline } from './Timeline';

const meta = {
  title: 'Viewers/Timeline',
  component: Timeline,
  parameters: { layout: 'padded' },
  args: { label: 'Claim and revision history', events: EVENTS },
} satisfies Meta<typeof Timeline>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const OldestFirst: Story = { args: { order: 'oldest' } };
export const TokyoDays: Story = { args: { timeZone: 'Asia/Tokyo' } };
export const NoEvents: Story = { args: { events: [] } };
export const LongText: Story = {
  args: {
    events: [
      {
        id: 'l',
        at: '2026-10-12T09:30:00Z',
        title: 'A resolution that names every repository, every branch and every linked document it touched in one very long unbroken sentence',
        detail: `${'detail_'.repeat(60)}`,
        actor: { name: 'a-collaborator-with-a-very-long-display-name-that-goes-on', kind: 'human' },
        source: 'plan lineage with a long source name',
      },
    ],
  },
};
export const Dense: Story = { args: { events: manyEvents(120), limit: 60 } };
export const Adversarial: Story = {
  args: {
    events: [
      {
        id: 'x1',
        at: '2026-10-12T09:30:00Z',
        title: '<script>alert(1)</script>',
        detail: '<img src=x onerror=alert(1)>',
        actor: { name: 'admin\u202egnp.exe', kind: 'human' },
        source: 'nul\u0000source',
        links: [{ label: 'javascript link text', target: 'x' }],
      },
      { id: 'x2', at: 'not a time', title: 'zero\u200bwidth' },
    ],
  },
};
