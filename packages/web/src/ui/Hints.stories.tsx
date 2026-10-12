import type { Meta, StoryObj } from '@storybook/react-vite';

import { Hints } from './kit';

const items: [string[], string][] = [
  [['j', 'k'], 'move'],
  [['Enter'], 'open'],
  [['/'], 'search'],
];

const meta = { title: 'Kit/Hints', component: Hints, args: { items } } satisfies Meta<typeof Hints>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const LongText: Story = { args: { items: [[['Ctrl', 'Shift', 'Alt', 'P'], 'open the command palette from anywhere in the workspace, including inside a dialog']] } };
export const Dense: Story = { args: { items: Array.from({ length: 16 }, (_, i): [string[], string] => [[String.fromCharCode(97 + i)], `action ${i + 1}`]) } };
