import type { Meta, StoryObj } from '@storybook/react-vite';

import { GraphOutline } from './GraphOutline';
import { bigGraph, EDGES, NODES } from './samples';

const dense = bigGraph(150);

const meta = {
  title: 'Graph/GraphOutline',
  component: GraphOutline,
  parameters: { layout: 'padded' },
  args: { label: 'Release frontier graph, text form', nodes: NODES, edges: EDGES },
} satisfies Meta<typeof GraphOutline>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Selectable: Story = { args: { onSelect: () => {}, selectedId: 'build' } };
export const NoNodes: Story = { args: { nodes: [], edges: [] } };
export const DanglingEdges: Story = { args: { edges: [...EDGES, { from: 'ghost', to: 'plan', label: 'blocks' }] } };
export const LongText: Story = {
  args: {
    nodes: [
      {
        id: 'a',
        label: 'A task whose name goes on and on in one unbroken stretch of words that wraps in a narrow column',
        kind: 'task',
        status: 'warn',
        statusLabel: 'waiting for review',
        detail: `${'detail_'.repeat(40)}`,
      },
      { id: 'b', label: 'Next', kind: 'task' },
    ],
    edges: [{ from: 'a', to: 'b', label: 'blocks' }],
  },
};
export const Dense: Story = { args: { nodes: dense.nodes, edges: dense.edges } };
export const Cycle: Story = {
  args: {
    nodes: [
      { id: 'x', label: 'X' },
      { id: 'y', label: 'Y' },
    ],
    edges: [
      { from: 'x', to: 'y', label: 'depends on' },
      { from: 'y', to: 'x', label: 'depends on' },
    ],
  },
};
export const Adversarial: Story = {
  args: {
    nodes: [
      { id: 'x', label: '<img src=x onerror=alert(1)> \u202egnp.exe', kind: '<script>alert(1)</script>', status: 'danger', statusLabel: 'nul\u0000', detail: '<b>bold?</b>' },
    ],
    edges: [],
  },
};
