import type { Meta, StoryObj } from '@storybook/react-vite';

import { GraphCanvas } from './GraphCanvas';
import { bigGraph } from './samples';

// Bench only (ticket rice-ui-v1/22): GraphCanvas over 200 and over 2,000 nodes, so bench/graph-render.mjs can measure the render,
// DOM size and pan cost. Tagged `bench`: the catalog gate skips it. docs/graph.md has the numbers.
const g200 = bigGraph(200);
const g2000 = bigGraph(2000);

const meta = {
  title: 'Bench/Graph nodes',
  tags: ['bench'],
  parameters: { layout: 'padded' },
  render: () => <GraphCanvas label="200 nodes" nodes={g200.nodes} edges={g200.edges} height={600} />,
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Nodes200: Story = {};
export const Nodes2000: Story = { render: () => <GraphCanvas label="2000 nodes" nodes={g2000.nodes} edges={g2000.edges} height={600} /> };
