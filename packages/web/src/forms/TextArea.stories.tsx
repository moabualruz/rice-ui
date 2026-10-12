import type { Meta, StoryObj } from '@storybook/react-vite';

import { TextArea } from './TextField';

const meta = { title: 'Forms/TextArea', component: TextArea, args: { label: 'Notes' }, parameters: { layout: 'padded' } } satisfies Meta<typeof TextArea>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithValue: Story = { args: { defaultValue: 'First line\nSecond line', description: 'Markdown is not rendered.' } };
export const Disabled: Story = { args: { isDisabled: true, defaultValue: 'Locked' } };
export const Invalid: Story = { args: { isInvalid: true, errorMessage: 'Notes cannot be empty.' } };
export const LongText: Story = {
  args: {
    label: 'Notes about the change that every reviewer reads before the plan is applied to the workspace',
    defaultValue: 'A very long unbroken line of text that has to wrap inside the field instead of widening the page. '.repeat(8),
  },
};
export const Dense: Story = { args: { rows: 12, defaultValue: Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join('\n') } };
