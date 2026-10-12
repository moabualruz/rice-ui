import type { Meta, StoryObj } from '@storybook/react-vite';

import { TextField } from './TextField';

// FieldError renders inside a React Aria field, so its stories are fields that are invalid.
const meta = {
  title: 'Forms/FieldError',
  component: TextField,
  args: { label: 'Listen address', isInvalid: true, defaultValue: 'nonsense' },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof TextField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { errorMessage: 'Enter a host and a port, such as 127.0.0.1:7450.' } };
export const Valid: Story = { args: { isInvalid: false, defaultValue: '127.0.0.1:7450', errorMessage: 'Never shown while the field is valid.' } };
export const FromValidate: Story = {
  args: { isInvalid: undefined, validate: (v: string) => (/^[\w.-]+:\d+$/.test(v) ? null : 'Enter a host and a port.'), errorMessage: undefined },
};
export const LongText: Story = {
  args: { errorMessage: 'The address does not name a host and a port, and it cannot be resolved by any of the resolvers that this machine is configured to use. '.repeat(3) },
};
export const Dense: Story = {
  render: (args) => (
    <div style={{ display: 'grid', gap: 8 }}>
      {Array.from({ length: 6 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a static demo list
        <TextField key={i} {...args} label={`Address ${i + 1}`} errorMessage={`Address ${i + 1} is not valid.`} />
      ))}
    </div>
  ),
};
