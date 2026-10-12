import type { Meta, StoryObj } from '@storybook/react-vite';

import { ComboBox } from './Select';

const items = ['Amman', 'Berlin', 'Cairo', 'Dublin', 'Edinburgh', 'Frankfurt'].map((label) => ({ id: label.toLowerCase(), label }));

const meta = { title: 'Forms/ComboBox', component: ComboBox, args: { label: 'City', items }, parameters: { layout: 'padded' } } satisfies Meta<typeof ComboBox>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { placeholder: 'Type to filter' } };
export const WithValue: Story = { args: { defaultSelectedKey: 'cairo', description: 'Type to filter the list.' } };
export const Disabled: Story = { args: { isDisabled: true, defaultSelectedKey: 'cairo' } };
export const Invalid: Story = { args: { isInvalid: true, errorMessage: 'Choose a city from the list.' } };
export const NoOptions: Story = { args: { items: [], description: 'No city is available yet.' } };
export const LongText: Story = {
  args: {
    label: 'The city where the machine that runs the nightly pipeline of the northern region is located',
    items: [{ id: 'long', label: 'A very long city name that has to wrap '.repeat(3) }, ...items],
  },
};
export const Dense: Story = { args: { items: Array.from({ length: 80 }, (_, i) => ({ id: `c${i}`, label: `City ${i + 1}` })) } };
