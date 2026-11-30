import type { Meta, StoryObj } from '@storybook/react-vite';

import { Illustration } from './Illustration';

// A sample drawing in the current color: the kit ships the slot, a product passes its own drawings.
const drawing = {
  size: [160, 120],
  viewBox: [0, 0, 160, 120],
  shapes: [
    { d: 'M20 100h120', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' },
    { d: 'M40 100V60l40-30 40 30v40', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinejoin: 'round' },
    { d: 'M70 100V75h20v25', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeDasharray: '4 3' },
  ],
} as const;

const meta = { title: 'Kit/Illustration', component: Illustration, args: { drawing } } satisfies Meta<typeof Illustration>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Small: Story = { args: { width: 80, height: 60 } };
