import { ajvValidator } from '@moabualruz/rice-ui-core/ajv';
import { createDraftStore } from '@moabualruz/rice-ui-core/config';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { effective, schema, steps, values } from './fixtures';
import { Wizard } from './Wizard';

const validator = ajvValidator(values);

const meta = {
  title: 'Config/Wizard',
  component: Wizard,
  parameters: { layout: 'padded' },
  args: { 'aria-label': 'Setup', schema, valuesSchema: values, effective, steps, validator },
} satisfies Meta<typeof Wizard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithDraft: Story = { args: { draft: createDraftStore('story:wizard') } };
export const WithCancel: Story = { args: { onCancel: () => undefined } };
export const Resumed: Story = {
  args: {
    draft: {
      degraded: false,
      load: async () => ({ version: 1, index: 2, reached: 2, values: { 'retention.reportsDays': '120' } }),
      save: async () => undefined,
      clear: async () => undefined,
    },
  },
};
export const DraftNotSaved: Story = {
  args: {
    draft: {
      degraded: true,
      load: async () => undefined,
      save: async () => undefined,
      clear: async () => undefined,
    },
  },
};
export const OneStep: Story = { args: { steps: [{ id: 'all', title: 'Everything', keys: schema.keys.map((k) => k.key) }] } };
export const LongText: Story = {
  args: {
    steps: steps.map((s) => ({
      ...s,
      title: `${s.title} settings that are named at great length`,
      description: 'A description of the step that goes on for long enough to wrap. '.repeat(3),
    })),
  },
};
