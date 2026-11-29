import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { PasswordStrength } from './PasswordStrength';
import { TextField } from './TextField';

const meta = { title: 'Forms/PasswordStrength', component: PasswordStrength, args: { password: 'frogPond7ake' }, parameters: { layout: 'padded' } } satisfies Meta<
  typeof PasswordStrength
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = { args: { password: '' } };
export const TooShort: Story = { args: { password: 'Ab1!' } };
export const Guessable: Story = { args: { password: 'Password123!' } };
export const Strong: Story = { args: { password: 'frog pond lake hill forest' } };
export const CustomPolicy: Story = { args: { password: 'frogpondla', policy: { minLength: 6, recommendedLength: 10 } } };
export const LongText: Story = { args: { password: 'x'.repeat(140) } };
export const WithField: Story = {
  render: () => {
    const [value, setValue] = useState('');
    return (
      <div style={{ display: 'grid', gap: 8, maxWidth: 360 }}>
        <TextField label="New password" type="password" value={value} onChange={setValue} />
        <PasswordStrength password={value} />
      </div>
    );
  },
};
