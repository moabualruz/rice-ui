// The CFG-0 golden data of the configuration components (packages/core/test/fixtures/config), typed for the catalog and
// the forms screen. The fixture is shared with the core, web and native tests.
import type { ConfigSchemaResult, EffectiveEntry, JsonSchemaNode, WizardStep } from '@moabualruz/rice-ui-core/config';
import valuesSchema from '../../../packages/core/test/fixtures/config/values.schema.json';
import five from '../../../packages/core/test/fixtures/config/wizard-five-step.json';

export const schema = five.schema as unknown as ConfigSchemaResult;
export const effective = five.effective as unknown as EffectiveEntry[];
export const steps = five.steps as WizardStep[];
export const values = valuesSchema as unknown as JsonSchemaNode;
export const answers = five.answers as Record<string, string>;
