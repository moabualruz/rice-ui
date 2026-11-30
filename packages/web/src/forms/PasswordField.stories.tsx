import type { Meta, StoryObj } from '@storybook/react-vite';

import { PasswordField } from './PasswordField';

const meta = { title: 'Forms/PasswordField', component: PasswordField, args: { label: 'Password' }, parameters: { layout: 'padded' } } satisfies Meta<typeof PasswordField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Revealed: Story = { args: { defaultValue: 'correct horse battery staple', defaultRevealed: true } };
export const NewPassword: Story = { args: { label: 'New password', purpose: 'new-password', isRequired: true, description: 'At least 8 characters.' } };
export const Disabled: Story = { args: { isDisabled: true, defaultValue: 'hunter22' } };
export const Invalid: Story = { args: { isInvalid: true, errorMessage: 'The password is too short.', defaultValue: 'abc' } };
export const LongText: Story = {
  args: { label: 'Password of the service account that signs every scheduled export of the organization', description: 'Rotated by the vault. '.repeat(8) },
};
export const Dense: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 8 }}>
      {['Current password', 'New password', 'Repeat the new password'].map((label) => (
        <PasswordField key={label} label={label} purpose={label === 'Current password' ? 'current-password' : 'new-password'} />
      ))}
    </div>
  ),
};
