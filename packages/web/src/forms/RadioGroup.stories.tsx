import type { Meta, StoryObj } from '@storybook/react-vite';

import { Radio, RadioGroup } from './RadioGroup';

const meta = {
  title: 'Forms/RadioGroup',
  component: RadioGroup,
  args: {
    label: 'Profile',
    defaultValue: 'team',
    children: [
      <Radio key="local" value="local">
        Local
      </Radio>,
      <Radio key="team" value="team">
        Team
      </Radio>,
      <Radio key="ci" value="ci">
        CI
      </Radio>,
    ],
  },
} satisfies Meta<typeof RadioGroup>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { defaultValue: undefined, description: 'Pick the profile that matches where this runs.' } };
export const Selected: Story = {};
export const Disabled: Story = { args: { isDisabled: true } };
export const Invalid: Story = { args: { defaultValue: undefined, isRequired: true, isInvalid: true, errorMessage: 'Choose a profile.' } };
export const LongText: Story = {
  args: {
    label: 'The profile that decides which configuration layers apply and which are locked by the server administrator',
    children: [
      <Radio key="a" value="a">
        {'A profile with a very long description that has to wrap inside the group instead of overflowing the page '.repeat(2)}
      </Radio>,
      <Radio key="b" value="b">
        Short
      </Radio>,
    ],
  },
};
export const Dense: Story = {
  args: {
    children: Array.from({ length: 20 }, (_, i) => `r${i}`).map((id, i) => <Radio key={id} value={id}>{`Choice ${i + 1}`}</Radio>),
  },
};
