import type { Meta, StoryObj } from '@storybook/react-vite';

import { Disclosure, DisclosureGroup } from './Disclosure';

const meta = {
  title: 'Layout/Disclosure',
  component: Disclosure,
  args: { title: 'Advanced settings', children: 'Timeouts, retries and the proxy address.' },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Disclosure>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Expanded: Story = { args: { defaultExpanded: true } };
export const Disabled: Story = { args: { isDisabled: true } };
export const LongText: Story = {
  args: {
    defaultExpanded: true,
    title: 'Settings that apply to every member and every key of the organization, including inherited limits',
    children: 'Long panel text that wraps across many lines. '.repeat(20),
  },
};
export const Accordion: Story = {
  render: () => (
    <DisclosureGroup defaultExpandedKeys={['one']}>
      <Disclosure id="one" title="Who can sign in">
        Members of the organization.
      </Disclosure>
      <Disclosure id="two" title="How keys are issued">
        Each key is shown once.
      </Disclosure>
      <Disclosure id="three" title="Where usage is recorded">
        In the ledger.
      </Disclosure>
    </DisclosureGroup>
  ),
};
export const Dense: Story = {
  render: () => (
    <DisclosureGroup allowsMultipleExpanded>
      {Array.from({ length: 12 }, (_, i) => `d${i}`).map((id, i) => (
        <Disclosure key={id} id={id} title={`Section ${i + 1}`}>{`Panel ${i + 1}`}</Disclosure>
      ))}
    </DisclosureGroup>
  ),
};
