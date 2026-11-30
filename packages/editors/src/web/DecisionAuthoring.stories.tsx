import { I18nProvider } from '@moabualruz/rice-ui-web';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { arabicDecisionMessages, decisionContext, newIds } from '../../test/decisionFixture.ts';
import { DecisionEditor } from '../decision/controller.ts';
import type { DecisionAction } from '../decision/types.ts';
import { DecisionAuthoring } from './DecisionAuthoring.tsx';

// The editor runs on the synthetic decision model of the tests with synthetic ports; nothing here talks to a service.
function editor(allowed?: readonly DecisionAction[], change?: (context: ReturnType<typeof decisionContext>) => void) {
  const context = decisionContext(allowed);
  change?.(context);
  const value = new DecisionEditor(context, newIds(), { validate: () => new Promise(() => {}) } as never);
  value.select(context.model.decisions[0]?.id ?? null);
  return value;
}

const meta = {
  title: 'Editors/DecisionAuthoring',
  component: DecisionAuthoring,
  args: { editor: editor() },
} satisfies Meta<typeof DecisionAuthoring>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const ReadOnly: Story = { args: { editor: editor(['inspect']) } };
export const Pending: Story = {
  args: {
    editor: (() => {
      const value = editor();
      void value.validate();
      return value;
    })(),
  },
};
export const Unavailable: Story = { args: { editor: new DecisionEditor(null, newIds()) } };
export const Held: Story = {
  args: {
    editor: (() => {
      const value = editor();
      void value.save();
      return value;
    })(),
  },
};
export const LongNames: Story = {
  args: {
    editor: editor(undefined, (context) => {
      const table = context.model.decisions[0];
      if (table) table.name = 'Reroute allowed when the declared value and the insured value both stay inside the agreed recovery limit';
    }),
  },
};
export const Compact: Story = { args: { density: 'compact' } };
// The kit i18n and RTL contract (docs/i18n.md): the product's Arabic catalog through I18nProvider, mirrored right to left.
export const ArabicRtl: Story = {
  decorators: [
    (Story) => (
      <I18nProvider locale="ar" messages={arabicDecisionMessages}>
        <Story />
      </I18nProvider>
    ),
  ],
};
