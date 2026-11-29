import type { Meta, StoryObj } from '@storybook/react-vite';

import { Notice } from '../overlays/Notice';
import { Button } from '../ui/kit';
import { ThemeRoot } from './ThemeRoot';

const Sample = ({ title }: { title: string }) => (
  <div style={{ display: 'grid', gap: 12, padding: 16 }}>
    <Notice title={title} tone="info">
      Every token inside follows the root.
    </Notice>
    <Button>Continue</Button>
  </div>
);

const meta = {
  title: 'Theme/ThemeRoot',
  component: ThemeRoot,
  args: { theme: 'observatory', mode: 'dark', density: 'comfortable', paint: true, children: <Sample title="Observatory dark" /> },
  argTypes: {
    theme: { control: 'inline-radio', options: ['observatory', 'atelier', 'terminal'] },
    mode: { control: 'inline-radio', options: ['dark', 'light'] },
    density: { control: 'inline-radio', options: ['comfortable', 'compact'] },
    dir: { control: 'inline-radio', options: ['ltr', 'rtl'] },
  },
} satisfies Meta<typeof ThemeRoot>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Compact: Story = { args: { density: 'compact', children: <Sample title="Compact density" /> } };
export const SideBySide: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
      <ThemeRoot theme="observatory" mode="light" paint>
        <Sample title="Observatory light" />
      </ThemeRoot>
      <ThemeRoot theme="atelier" mode="dark" paint>
        <Sample title="Atelier dark" />
      </ThemeRoot>
      <ThemeRoot theme="terminal" mode="light" density="compact" paint>
        <Sample title="Terminal light, compact" />
      </ThemeRoot>
    </div>
  ),
};
export const RightToLeft: Story = {
  args: { dir: 'rtl', lang: 'ar', children: <Sample title="A long title that wraps inside a right to left theme root to show that layout follows the direction" /> },
};
