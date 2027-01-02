import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n';
import { Button } from './Button';
import { KeyboardHint } from './KeyboardHint';

const meta = {
  title: 'Kit/KeyboardHint',
  component: KeyboardHint,
  args: { shortcut: 'Mod+K', platform: 'other', evidence: 'physical', spoken: { apple: 'Command K', other: 'Control K' } },
  render: (args) => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      <Button>Open search</Button>
      <KeyboardHint {...args} />
    </div>
  ),
} satisfies Meta<typeof KeyboardHint>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Apple: Story = { args: { platform: 'apple' } };
export const HiddenOnTouch: Story = { args: { evidence: 'touch' } };
export const Sequence: Story = { args: { shortcut: 'G F', spoken: { apple: 'G then F', other: 'G then F' } } };
export const LongText: Story = {
  args: { shortcut: 'Ctrl+Alt+Shift+Backspace', spoken: { apple: 'Control Option Shift Backspace', other: 'Control Alt Shift Backspace' } },
};
export const ArabicRtl: Story = {
  args: { shortcut: 'G F', spoken: { apple: 'G ثم F', other: 'G ثم F' } },
  render: (args) => (
    <I18nProvider locale="ar">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <Button>فتح البحث</Button>
        <KeyboardHint {...args} />
      </div>
    </I18nProvider>
  ),
};
