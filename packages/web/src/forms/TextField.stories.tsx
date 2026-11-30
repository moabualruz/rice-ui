import type { Meta, StoryObj } from '@storybook/react-vite';

import { TextField } from './TextField';

const meta = { title: 'Forms/TextField', component: TextField, args: { label: 'Display name' }, parameters: { layout: 'padded' } } satisfies Meta<typeof TextField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithValue: Story = { args: { defaultValue: 'Mo', description: 'Shown next to your work.' } };
export const Required: Story = { args: { isRequired: true } };
export const Disabled: Story = { args: { isDisabled: true, defaultValue: 'Mo' } };
export const ReadOnly: Story = { args: { isReadOnly: true, defaultValue: 'Mo' } };
export const Invalid: Story = { args: { isInvalid: true, defaultValue: 'x', errorMessage: 'Use at least 2 characters.' } };
export const LongText: Story = {
  args: {
    label: 'The name that appears next to every comment, review and claim you make in the workspace',
    description: 'This text is long on purpose so that it wraps instead of growing the page. '.repeat(3),
    isInvalid: true,
    errorMessage: 'The name must be unique across every organization that this account belongs to, and this one is not. '.repeat(2),
    defaultValue: 'A very long value that keeps going and going '.repeat(4),
  },
};
export const Dense: Story = {
  render: (args) => (
    <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
      {Array.from({ length: 12 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a static demo list
        <TextField key={i} {...args} label={`Field ${i + 1}`} />
      ))}
    </div>
  ),
};
/** Normalization runs once, on blur or Enter outside an IME composition: type spaces around the text, then press Enter. */
export const Commit: Story = {
  args: {
    label: 'Reference',
    description: 'Spaces and line breaks are cleaned when you leave the field.',
    normalize: (raw) => ({ kind: 'ok', value: raw.replace(/\s+/g, ' ').trim() }),
  },
};
export const ReadOnlyWithReason: Story = { args: { isReadOnly: true, defaultValue: 'RJ 612', readOnlyReason: 'Set by the carrier.' } };
