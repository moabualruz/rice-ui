import type { Meta, StoryObj } from '@storybook/react-vite';

import { SearchResults } from './SearchResults';

const results = [
  { id: '1', title: 'Build pipeline', href: '#1', snippet: 'matched in the job name', source: 'gateway', scope: 'main' },
  { id: '2', title: 'Lint report', snippet: 'matched in the report title', source: 'index' },
  { id: '3', title: 'Deploy to staging', href: '#3', source: 'gateway', scope: 'release/2.4' },
];

const meta = {
  title: 'Data/SearchResults',
  component: SearchResults,
  args: { 'aria-label': 'Search results', results, scope: 'Project Alpha, all branches', total: { state: 'observed', value: 3 }, coverage: { answered: 5, total: 5 } },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof SearchResults>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Partial: Story = { args: { total: { state: 'unavailable' }, coverage: { answered: 3, total: 5, missing: ['billing', 'gateway'], reason: 'Two sources timed out.' } } };
export const Empty: Story = { args: { results: [], total: { state: 'observed', value: 0 } } };
export const EmptyPartial: Story = { args: { results: [], total: { state: 'observed', value: 0 }, coverage: { answered: 1, total: 2, missing: ['index'] } } };
export const LongText: Story = {
  args: {
    results: [
      {
        id: 'x',
        title: 'A result whose title is long enough to wrap in a narrow column of a phone held upright and keep wrapping',
        snippet: 'matched text '.repeat(30),
        source: 'a source with a long name',
        scope: 'release/a-very-long-branch-name-that-keeps-going',
      },
    ],
  },
};
export const Dense: Story = { args: { results: Array.from({ length: 40 }, (_, i) => ({ id: `r${i}`, title: `Result ${i + 1}`, source: 'gateway' })) } };
