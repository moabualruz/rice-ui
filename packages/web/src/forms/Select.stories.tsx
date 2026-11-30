import type { Meta, StoryObj } from '@storybook/react-vite';

import { Select } from './Select';

const items = [
  { id: 'json', label: 'JSON' },
  { id: 'html', label: 'HTML' },
  { id: 'text', label: 'Plain text' },
  { id: 'pdf', label: 'PDF (not available)', isDisabled: true },
];

const meta = { title: 'Forms/Select', component: Select, args: { label: 'Report format', items }, parameters: { layout: 'padded' } } satisfies Meta<typeof Select>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithValue: Story = { args: { defaultSelectedKey: 'html', description: 'The format of exported reports.' } };
export const Required: Story = { args: { isRequired: true } };
export const Disabled: Story = { args: { isDisabled: true, defaultSelectedKey: 'json' } };
export const Invalid: Story = { args: { isInvalid: true, errorMessage: 'Choose a format.' } };
export const LongText: Story = {
  args: {
    label: 'The format that every exported report, audit trail and evidence bundle is written in',
    defaultSelectedKey: 'long',
    items: [{ id: 'long', label: 'A very long option label that would overflow the trigger if it did not wrap '.repeat(2) }, ...items],
  },
};
export const Dense: Story = { args: { items: Array.from({ length: 60 }, (_, i) => ({ id: `o${i}`, label: `Option ${i + 1}` })) } };
export const Empty: Story = { args: { items: [] } };
export const Multiple: Story = { args: { label: 'Report formats', selectionMode: 'multiple', defaultValue: ['json', 'html'] } };
