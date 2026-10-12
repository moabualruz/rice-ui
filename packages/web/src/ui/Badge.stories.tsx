import type { Meta, StoryObj } from '@storybook/react-vite';

import { Badge, type Tone } from './kit';

const tones: Tone[] = ['success', 'info', 'warn', 'danger', 'neutral'];

const meta = { title: 'Kit/Badge', component: Badge, args: { children: 'Ready' } } satisfies Meta<typeof Badge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Tones: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      {tones.map((tone) => (
        <Badge key={tone} tone={tone}>
          {tone}
        </Badge>
      ))}
    </div>
  ),
};
export const Danger: Story = { args: { tone: 'danger', children: 'Failed' } };
export const LongText: Story = { args: { tone: 'info', children: 'Waiting for the upstream pipeline to publish a release candidate' } };
export const Dense: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', maxWidth: 360 }}>
      {Array.from({ length: 24 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a static demo list
        <Badge key={i} tone={tones[i % tones.length]}>{`lane-${i}`}</Badge>
      ))}
    </div>
  ),
};
