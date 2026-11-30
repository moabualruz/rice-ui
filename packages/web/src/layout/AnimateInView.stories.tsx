import type { Meta, StoryObj } from '@storybook/react-vite';
import { AnimateInView } from './AnimateInView';
import { Card } from './Card';

const meta = {
  title: 'Layout/AnimateInView',
  component: AnimateInView,
  args: { children: <Card title="Route every request">Keys, limits and spend in one place.</Card> },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof AnimateInView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Animations: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 12 }}>
      {(['fade-up', 'fade-in', 'scale-in', 'fade-start', 'fade-end'] as const).map((animation, i) => (
        <AnimateInView key={animation} animation={animation} delay={i * 80}>
          <Card title={animation}>Revealed when scrolled into view.</Card>
        </AnimateInView>
      ))}
    </div>
  ),
};
export const LongText: Story = { args: { children: <p>{'Every connected upstream account and every member key of the organization. '.repeat(12)}</p> } };
export const Dense: Story = {
  render: () => (
    <ul style={{ display: 'grid', gap: 4, listStyle: 'none', padding: 0, margin: 0 }}>
      {Array.from({ length: 20 }, (_, i) => `item-${i}`).map((id, i) => (
        <AnimateInView key={id} as="li" animation="fade-in" delay={i * 20}>
          {`Item ${i + 1}`}
        </AnimateInView>
      ))}
    </ul>
  ),
};
