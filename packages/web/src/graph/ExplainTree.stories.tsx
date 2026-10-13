import type { Meta, StoryObj } from '@storybook/react-vite';

import { ExplainTree } from './ExplainTree';
import { EXPLAIN } from './samples';

const meta = {
  title: 'Graph/ExplainTree',
  component: ExplainTree,
  parameters: { layout: 'padded' },
  args: { label: 'Why listen.address is 127.0.0.1:8080', nodes: EXPLAIN },
} satisfies Meta<typeof ExplainTree>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const RootsOnly: Story = { args: { defaultExpanded: 'roots' } };
export const NothingToExplain: Story = { args: { nodes: [] } };
export const UnknownSources: Story = {
  args: {
    nodes: [
      {
        id: 'u',
        label: 'A fact nobody could source',
        status: 'unknown',
        statusLabel: 'unknown',
        children: [{ id: 'v', label: 'Its cause', status: 'partial', statusLabel: 'partial' }],
      },
    ],
  },
};
export const LongText: Story = {
  args: {
    nodes: [
      {
        id: 'l',
        label: 'A layer whose label is long enough to wrap over several lines in a narrow column and still be read in full by everyone',
        status: 'success',
        statusLabel: 'won after a very long deliberation',
        source: 'a source with a long unbroken name like repository_config_override_for_the_production_environment',
        revision: 'a-very-long-revision-identifier-0123456789abcdef',
        permissionEpoch: 123456789,
      },
    ],
  },
};
function chain(depth: number, prefix = 'c'): (typeof EXPLAIN)[number] {
  return {
    id: `${prefix}${depth}`,
    label: `Cause ${depth}`,
    status: depth % 2 ? 'info' : 'neutral',
    statusLabel: depth % 2 ? 'applied' : 'overridden',
    source: `layer ${depth}`,
    revision: String(depth),
    permissionEpoch: 7,
    children: depth > 0 ? [chain(depth - 1, prefix)] : undefined,
  };
}
export const Dense: Story = { args: { nodes: Array.from({ length: 12 }, (_, i) => chain(5, `r${i}`)) } };
export const Adversarial: Story = {
  args: {
    nodes: [
      {
        id: 'x',
        label: '<img src=x onerror=alert(1)> \u202egnp.exe',
        status: 'danger',
        statusLabel: 'nul\u0000',
        source: '<script>alert(1)</script>',
        revision: 'zero\u200bwidth',
        permissionEpoch: 1,
      },
    ],
  },
};
