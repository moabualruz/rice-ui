import type { Meta, StoryObj } from '@storybook/react-vite';

import { Status, type Tone } from './kit';

const tones: Tone[] = ['success', 'info', 'warn', 'danger', 'neutral'];

const meta = { title: 'Kit/Status', component: Status, args: { tone: 'success', word: 'Ready' } } satisfies Meta<typeof Status>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Danger: Story = { args: { tone: 'danger', word: 'Offline', why: 'The runner has not reported for 15 minutes' } };
export const LongReason: Story = {
  args: { tone: 'warn', word: 'Degraded', why: 'The last twelve heartbeats arrived late and the clock skew against the server exceeds the configured budget of five seconds' },
};
export const Dense: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 4 }}>
      {Array.from({ length: 20 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a static demo list
        <Status key={i} tone={tones[i % tones.length]} word={`runner-${i}`} />
      ))}
    </div>
  ),
};
