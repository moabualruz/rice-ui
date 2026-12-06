import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { SankeyChart, type SankeyChartProps, type SankeyChartSelection } from './SankeyChart';

const nodes = [
  { id: 'mountain', label: 'Mountain spring' },
  { id: 'reservoir', label: 'Reservoir' },
  { id: 'houses', label: 'Homes' },
  { id: 'orchard', label: 'Orchard' },
];
const links = [
  { id: 'supply', source: 'mountain', target: 'reservoir', value: '100 L' },
  { id: 'houses', source: 'reservoir', target: 'houses', value: '65 L' },
  { id: 'orchard', source: 'reservoir', target: 'orchard', value: '35 L' },
];

const meta = {
  title: 'Charts/SankeyChart',
  component: SankeyChart,
  parameters: { layout: 'padded' },
  args: {
    label: 'Daily water flow',
    nodes,
    links,
    renderPlot: () => (
      <svg aria-hidden="true" width="100%" height={140} viewBox="0 0 340 140">
        <path d="M40 50 H160" fill="none" stroke="var(--cat-1)" strokeWidth="50" />
        <path d="M160 41 C240 41 240 29 300 29" fill="none" stroke="var(--cat-2)" strokeWidth="32.5" />
        <path d="M160 66 C240 66 240 98 300 98" fill="none" stroke="var(--cat-3)" strokeWidth="17.5" />
      </svg>
    ),
  },
} satisfies Meta<typeof SankeyChart>;

export default meta;
type Story = StoryObj<typeof meta>;

function SelectablePlot(props: SankeyChartProps) {
  const [selection, setSelection] = useState<SankeyChartSelection>();
  return <SankeyChart {...props} selection={selection} onChange={setSelection} />;
}

export const Default: Story = { render: (props) => <SelectablePlot {...props} /> };
export const Empty: Story = { args: { nodes: [], links: [] } };
export const LongText: Story = {
  args: { nodes: nodes.map((node) => ({ ...node, label: `${node.label} with a longer descriptive monitoring label for this part of the watershed` })) },
};
