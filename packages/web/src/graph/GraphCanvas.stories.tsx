import type { Meta, StoryObj } from '@storybook/react-vite';

import { GraphCanvas } from './GraphCanvas';
import { bigGraph, EDGES, NODES } from './samples';

const dense = bigGraph(120);

const meta = {
  title: 'Graph/GraphCanvas',
  component: GraphCanvas,
  parameters: { layout: 'padded' },
  args: { label: 'Release frontier graph', nodes: NODES, edges: EDGES, height: 420 },
} satisfies Meta<typeof GraphCanvas>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Selected: Story = { args: { selectedId: 'build' } };
export const NoNodes: Story = { args: { nodes: [], edges: [] } };
export const DanglingEdges: Story = { args: { edges: [...EDGES, { from: 'ghost', to: 'plan', label: 'blocks' }] } };
export const LongText: Story = {
  args: {
    nodes: [
      {
        id: 'a',
        label: 'A task whose name is long enough to need an ellipsis in a node box and a title to read it',
        kind: 'task with a long kind word',
        status: 'warn',
        statusLabel: 'waiting for a review',
      },
      { id: 'b', label: 'The next one', kind: 'task' },
    ],
    edges: [{ from: 'a', to: 'b', label: 'blocks, and this edge label is long too' }],
  },
};
export const Dense: Story = { args: { nodes: dense.nodes, edges: dense.edges, height: 520 } };
export const Adversarial: Story = {
  args: {
    nodes: [
      { id: 'x', label: '<img src=x onerror=alert(1)> \u202egnp.exe', kind: '<script>alert(1)</script>', status: 'danger', statusLabel: 'nul\u0000' },
      { id: 'y', label: 'zero\u200bwidth' },
    ],
    edges: [{ from: 'x', to: 'y', label: '\u202eblocks' }],
  },
};
