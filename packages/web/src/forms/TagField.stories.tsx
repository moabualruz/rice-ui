import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { TagField } from './TagField';

const meta = {
  title: 'Forms/TagField',
  component: TagField,
  args: { label: 'Allowed models', defaultValue: ['gpt-large', 'claude-small'], description: 'Enter or comma adds a model; paste a list to add many.' },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof TagField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = { args: { defaultValue: [], placeholder: 'Add a model' } };
export const Disabled: Story = { args: { isDisabled: true } };
export const Invalid: Story = { args: { isInvalid: true, errorMessage: 'Add at least three models.' } };
export const Limited: Story = { args: { max: 3, maxLength: 12, isRequired: true } };
export const Controlled: Story = {
  render: (args) => {
    const [tags, setTags] = useState(['alpha']);
    return <TagField {...args} value={tags} onChange={setTags} />;
  },
};
export const LongText: Story = {
  args: { defaultValue: ['a model name that is far longer than any screen would want to show in one line', 'short'], maxLength: 200 },
};
export const Dense: Story = { args: { defaultValue: Array.from({ length: 30 }, (_, i) => `model-${i + 1}`) } };
