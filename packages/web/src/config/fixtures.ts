// Golden data for the ConfigForm, Wizard and SecretField stories and tests: a CFG-0 product (config/v1 shapes of
// rice-contracts v1.1.0) kept in packages/core/test/fixtures/config. Not part of the shipped package.
import type { ConfigSchemaResult, EffectiveEntry, JsonSchemaNode, LayerResolution, WizardStep } from '@moabualruz/rice-ui-core/config';
import valuesSchema from '../../../core/test/fixtures/config/values.schema.json';
import five from '../../../core/test/fixtures/config/wizard-five-step.json';

export const schema = five.schema as unknown as ConfigSchemaResult;
export const effective = five.effective as unknown as EffectiveEntry[];
export const steps = five.steps as WizardStep[];
export const answers = five.answers as Record<string, string>;
export const invalid = five.invalid as Record<string, string>;
export const expected = five.expected;
export const values = valuesSchema as unknown as JsonSchemaNode;

export const layers: LayerResolution[] = [
  {
    key: 'server.listen',
    precedence: ['built-in-defaults', 'system-or-server-file', 'user-file', 'committed-project-file', 'environment', 'cli-flags', 'request-parameters'],
    candidates: [
      { layer: 'built-in-defaults', value: '127.0.0.1:7450' },
      { layer: 'environment', value: '127.0.0.1:8080', sourceName: 'RICE_REVIEW_SERVER_LISTEN' },
    ],
    winner: { layer: 'environment', value: '127.0.0.1:8080', sourceName: 'RICE_REVIEW_SERVER_LISTEN' },
  },
];
