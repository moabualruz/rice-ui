import { ajvValidator } from '@moabualruz/rice-ui-core/ajv';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { ConfigForm } from './ConfigForm';
import { effective, layers, schema, values } from './fixtures';

const validator = ajvValidator(values);

const meta = {
  title: 'Config/ConfigForm',
  component: ConfigForm,
  parameters: { layout: 'padded' },
  args: { 'aria-label': 'Review configuration', schema, valuesSchema: values, effective, layers, validator },
} satisfies Meta<typeof ConfigForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithPreviews: Story = {
  args: {
    renderDryRun: ({ changes }) => <p>{`Dry run: ${changes.length} change(s) would be planned.`}</p>,
    renderApplyPlan: ({ changes }) => <p>{`Apply plan: ${changes.length} change(s) to write to the project file.`}</p>,
  },
};
export const AllLocked: Story = { args: { effective: effective.map((e) => ({ ...e, locked: true, sourceLayer: 'system-or-server-file' as const })) } };
export const WithErrors: Story = {
  args: {
    serverProblems: [{ code: 'bad-address', key: 'server.listen', message: 'The listen address is not host:port.', severity: 'error' }],
  },
};
export const NoKeys: Story = { args: { schema: { ...schema, keys: [] }, effective: [] } };
export const LongText: Story = {
  args: {
    schema: {
      ...schema,
      keys: schema.keys.map((k) => ({
        ...k,
        description: `${k.description ?? 'A setting'} that is described at great length so that the text has to wrap inside the field and never widen the page. `.repeat(2),
      })),
    },
    valuesSchema: undefined,
  },
};
export const Dense: Story = {
  args: {
    schema: {
      ...schema,
      keys: Array.from({ length: 30 }, (_, i) => ({
        key: `group${Math.floor(i / 6)}.setting${i}`,
        type: (['string', 'integer', 'boolean', 'duration', 'string', 'integer'] as const)[i % 6],
        secret: false,
        default: i % 6 === 2 ? false : '',
      })),
    },
    valuesSchema: undefined,
    validator: undefined,
    effective: [],
    layers: [],
  },
};
