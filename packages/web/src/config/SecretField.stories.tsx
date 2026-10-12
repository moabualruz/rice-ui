import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { SecretField } from './SecretField';

function Controlled({ initial, ...rest }: { initial: string } & Omit<React.ComponentProps<typeof SecretField>, 'value' | 'onChange'>) {
  const [value, setValue] = useState(initial);
  return <SecretField {...rest} value={value} onChange={setValue} />;
}

const meta = { title: 'Config/SecretField', component: SecretField, args: { label: 'Forge API token (reference)' }, parameters: { layout: 'padded' } } satisfies Meta<
  typeof SecretField
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => <Controlled {...args} initial="openbao://kv/example/forge#token" description="A reference such as openbao://MOUNT/PATH#FIELD." />,
};
export const Empty: Story = { render: (args) => <Controlled {...args} initial="" /> };
export const Disabled: Story = { render: (args) => <Controlled {...args} initial="env:RICE_REVIEW_TOKEN" isDisabled /> };
export const RawValueRefused: Story = {
  render: (args) => <Controlled {...args} initial="a-credential-pasted-by-mistake" isInvalid errorMessage="A secret field takes a reference, never the secret itself." />,
};
export const LongText: Story = {
  render: (args) => (
    <Controlled
      {...args}
      label="The reference to the credential that the server presents to the forge when it reads repository metadata"
      initial="openbao://kv/example/a/very/long/path/to/a/credential/stored/in/the/vault#field-name"
    />
  ),
};
export const Dense: Story = {
  render: (args) => (
    <div style={{ display: 'grid', gap: 8 }}>
      {Array.from({ length: 8 }, (_, i) => `s${i}`).map((id, i) => (
        <Controlled key={id} {...args} label={`Credential ${i + 1}`} initial={i % 2 ? 'env:RICE_TOKEN' : ''} />
      ))}
    </div>
  ),
};
