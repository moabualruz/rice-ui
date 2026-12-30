import type { ReactNode } from 'react';

import type { ConfigProblem, ConfigSchemaResult, EffectiveEntry, JsonSchemaNode, LayerName, LayerResolution, PlannedChange, SchemaValidator } from '../config.js';
import type { ConfigLabels } from '../configLabels.js';
import type { AccessibleName } from './accessibleName.js';

// The ConfigForm contract: the one props type the web (packages/web/src/config/ConfigForm.tsx) and native
// (packages/native/src/config/ConfigForm.tsx) renderers both take (docs/STANDARD.md). The English words are
// defaultConfigLabels in @moabualruz/rice-ui-core/config.

export type ConfigPreviewContext = { changes: PlannedChange[]; typed: Record<string, unknown>; hasErrors: boolean };

/** The form takes its accessible name as `aria-label` or `accessibilityLabel` ("Review configuration"). */
export type ConfigFormProps = AccessibleName & {
  schema: ConfigSchemaResult;
  /** The product's values JSON Schema: refines titles, descriptions and bounds. */
  valuesSchema?: JsonSchemaNode;
  effective: readonly EffectiveEntry[];
  /** Per-key layer resolutions for the explain panel (config/v1/layer). */
  layers?: readonly LayerResolution[];
  /** ajvValidator(valuesSchema) or cfworkerValidator(valuesSchema). */
  validator?: SchemaValidator;
  /** Editing a field clears its server problems until a new answer, including a severity change. For the same code and key, the error message takes priority over a warning. */
  serverProblems?: readonly ConfigProblem[];
  /** The layer this form writes; default the committed project file. An edit below a winning layer is flagged as overridden. */
  editLayer?: LayerName;
  /** Content of the dry-run panel, rendered when the person asks for a preview. */
  renderDryRun?: (context: ConfigPreviewContext) => ReactNode;
  /** Content of the apply-plan panel. */
  renderApplyPlan?: (context: ConfigPreviewContext) => ReactNode;
  onChange?: (state: { typed: Record<string, unknown>; changes: PlannedChange[]; hasErrors: boolean; dirty: boolean }) => void;
  labels?: Partial<ConfigLabels>;
};
