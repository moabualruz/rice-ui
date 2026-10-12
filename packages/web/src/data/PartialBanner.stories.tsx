import type { Meta, StoryObj } from '@storybook/react-vite';

import { PartialBanner } from './states';

const meta = {
  title: 'Data/PartialBanner',
  component: PartialBanner,
  args: { coverage: { answered: 3, total: 5, missing: ['gateway', 'billing'], reason: 'Two sources timed out.' } },
} satisfies Meta<typeof PartialBanner>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const FullCoverage: Story = { args: { coverage: { answered: 5, total: 5 } } };
export const NoSources: Story = { args: { coverage: { answered: 0, total: 0 } } };
export const LongText: Story = {
  args: {
    coverage: {
      answered: 1,
      total: 40,
      missing: Array.from({ length: 12 }, (_, i) => `connected-repository-number-${i + 1}`),
      reason: 'These sources did not answer within the time the view allows for one request.',
    },
  },
};
