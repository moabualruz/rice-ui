import type { Meta, StoryObj } from '@storybook/react-vite';

import { SearchField } from './SearchField';

const meta = { title: 'Forms/SearchField', component: SearchField, args: { label: 'Search work' }, parameters: { layout: 'padded' } } satisfies Meta<typeof SearchField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { placeholder: 'Search by title or id' } };
export const WithValue: Story = { args: { defaultValue: 'frontier' } };
export const Disabled: Story = { args: { isDisabled: true, defaultValue: 'frontier' } };
export const Invalid: Story = { args: { isInvalid: true, defaultValue: '??', errorMessage: 'Use letters and digits only.' } };
export const LongText: Story = { args: { label: 'Search every work item, document and revision in all linked repositories', defaultValue: 'a long query '.repeat(10) } };
export const Dense: Story = {
  render: (args) => (
    <div style={{ display: 'grid', gap: 8 }}>
      {Array.from({ length: 8 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a static demo list
        <SearchField key={i} {...args} label={`Search ${i + 1}`} defaultValue={i % 2 ? 'term' : ''} />
      ))}
    </div>
  ),
};
