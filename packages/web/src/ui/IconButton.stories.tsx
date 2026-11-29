import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n';
import { IconButton } from './IconButton';

const meta = { title: 'Kit/IconButton', component: IconButton, args: { icon: 'i-check', label: 'Mark as done' } } satisfies Meta<typeof IconButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Disabled: Story = { args: { isDisabled: true } };
export const Toggle: Story = { args: { icon: 'eye', label: 'Show hidden runs', isPressed: true } };
export const ArabicRtl: Story = {
  args: { icon: 'back', label: 'رجوع' },
  decorators: [
    (Story) => (
      <I18nProvider locale="ar">
        <Story />
      </I18nProvider>
    ),
  ],
};
export const LongLabel: Story = { args: { label: 'Release the claim and return this task to the open frontier for every agent' } };
