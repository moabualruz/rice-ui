import type { Meta, StoryObj } from '@storybook/react-vite';

import { FreshnessBadge } from './FreshnessBadge';
import { StatusMatrix } from './StatusMatrix';

const NOW = Date.UTC(2026, 9, 12, 14, 0, 0);
const MIN = 60_000;

const meta = {
  title: 'Status/StatusMatrix',
  component: StatusMatrix,
  parameters: { layout: 'padded' },
  args: {
    'aria-label': 'Change status',
    items: [
      { id: 'completeness', label: 'Completeness', tone: 'success', word: 'Complete' },
      { id: 'policy', label: 'Policy result', tone: 'danger', word: 'Failed', detail: 'Rule signed-commits did not pass' },
      { id: 'advisory', label: 'Advisory', tone: 'warn', word: 'Review suggested' },
    ],
  },
} satisfies Meta<typeof StatusMatrix>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Stale: Story = {
  args: {
    items: [
      { id: 'forge', label: 'Forge approval', tone: 'success', word: 'Approved', detail: <FreshnessBadge now={NOW} budgetMs={5 * MIN} observedAt={NOW - 3 * 3_600_000} /> },
      { id: 'policy', label: 'Policy result', tone: 'stale', word: 'Stale' },
      { id: 'coverage', label: 'Coverage', tone: 'partial', word: 'Partial', detail: '14 of 20 reports' },
    ],
  },
};
export const Unknown: Story = {
  args: {
    items: [
      { id: 'forge', label: 'Forge approval', tone: 'unknown', word: 'Unknown' },
      { id: 'policy', label: 'Policy result', tone: 'unknown', word: 'Not reported' },
      { id: 'coverage', label: 'Coverage', tone: 'neutral', word: 'Not applicable' },
    ],
  },
};
export const Empty: Story = { args: { items: [] } };
export const LongText: Story = {
  args: {
    items: [
      {
        id: 'policy',
        label: 'Policy result of the merge request after the most recent push to the source branch',
        tone: 'info',
        word: 'Evaluating',
        detail: 'The policy engine is still evaluating the head commit against every required rule of the target branch protection profile',
      },
    ],
  },
};
export const Dense: Story = {
  args: {
    items: Array.from({ length: 12 }, (_, i) => ({
      id: `s${i}`,
      label: `Source ${i + 1}`,
      tone: (['success', 'warn', 'danger', 'info', 'neutral'] as const)[i % 5],
      word: `State ${i + 1}`,
    })),
  },
};
