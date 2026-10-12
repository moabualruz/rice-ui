import type { Meta, StoryObj } from '@storybook/react-vite';

import { Checkbox, CheckboxGroup } from './Checkbox';

const meta = { title: 'Forms/Checkbox', component: Checkbox, args: { children: 'Send me a summary' } } satisfies Meta<typeof Checkbox>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Checked: Story = { args: { defaultSelected: true } };
export const Indeterminate: Story = { args: { isIndeterminate: true } };
export const Disabled: Story = { args: { isDisabled: true, defaultSelected: true } };
export const Invalid: Story = { args: { isInvalid: true } };
export const LongText: Story = { args: { children: 'Send me a summary of every change made to any work item that I watch, claim or review, once a day '.repeat(2) } };
export const Group: Story = {
  render: () => (
    <CheckboxGroup label="Notifications" description="Pick what you want to hear about." defaultValue={['claims']}>
      <Checkbox value="claims">Claims</Checkbox>
      <Checkbox value="reviews">Reviews</Checkbox>
      <Checkbox value="releases">Releases</Checkbox>
    </CheckboxGroup>
  ),
};
export const GroupInvalid: Story = {
  render: () => (
    <CheckboxGroup label="Notifications" isRequired isInvalid errorMessage="Pick at least one.">
      <Checkbox value="claims">Claims</Checkbox>
      <Checkbox value="reviews">Reviews</Checkbox>
    </CheckboxGroup>
  ),
};
export const Dense: Story = {
  render: () => (
    <CheckboxGroup label="Repositories">
      {Array.from({ length: 24 }, (_, i) => `r${i}`).map((id, i) => (
        <Checkbox key={id} value={id}>{`repository-${i + 1}`}</Checkbox>
      ))}
    </CheckboxGroup>
  ),
};
