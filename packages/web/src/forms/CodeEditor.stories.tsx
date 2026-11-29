import type { Meta, StoryObj } from '@storybook/react-vite';

import { CodeEditor } from './CodeEditor';

const sample = '{"model":"gpt-x","limits":{"rpm":60,"tpm":120000},"tags":["team","prod"]}';

const meta = {
  title: 'Forms/CodeEditor',
  component: CodeEditor,
  args: { label: 'Model mapping', defaultValue: sample, description: 'JSON object of upstream names by public name.' },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof CodeEditor>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = { args: { defaultValue: '', placeholder: '{ }' } };
export const Invalid: Story = { args: { defaultValue: '{\n  "rpm": 60,\n}' } };
export const PlainText: Story = { args: { language: 'text', label: 'Notes', defaultValue: 'Free text, no validation.' } };
export const ReadOnly: Story = { args: { isReadOnly: true } };
export const Disabled: Story = { args: { isDisabled: true } };
export const LongText: Story = {
  args: {
    label: 'Override parameters sent with every request routed through this channel to the upstream provider',
    defaultValue: JSON.stringify({ description: 'A long value. '.repeat(30), items: Array.from({ length: 30 }, (_, i) => i) }, null, 2),
  },
};
export const Dense: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(14rem, 1fr))' }}>
      {Array.from({ length: 6 }, (_, i) => `c${i}`).map((id, i) => (
        <CodeEditor key={id} label={`Header set ${i + 1}`} rows={3} defaultValue={`{"x-team":"${i}"}`} />
      ))}
    </div>
  ),
};
