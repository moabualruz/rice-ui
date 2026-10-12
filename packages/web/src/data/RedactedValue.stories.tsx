import type { Meta, StoryObj } from '@storybook/react-vite';

import { RedactedValue } from './states';

const meta = { title: 'Data/RedactedValue', component: RedactedValue, args: { value: { redacted: true, reason: 'retention policy' } } } satisfies Meta<typeof RedactedValue>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NoReason: Story = { args: { value: { redacted: true } } };
export const LongText: Story = {
  args: { value: { redacted: true, reason: 'the field is withheld from this audience by the retention policy of the owning project and every linked project' } },
};
