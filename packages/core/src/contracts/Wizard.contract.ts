import type { ReactNode } from 'react';

import type { ConfigProblem, ConfigSchemaResult, EffectiveEntry, JsonSchemaNode, LayerName, LayerResolution, PlannedChange, SchemaValidator } from '../config.js';
import type { ConfigLabels } from '../configLabels.js';
import type { DraftStore } from '../draftStore.js';
import type { WizardStep } from '../wizard.js';
import type { AccessibleName } from './accessibleName.js';

// The Wizard contract: the one props type the web (packages/web/src/config/Wizard.tsx) and native
// (packages/native/src/config/Wizard.tsx) renderers both take (docs/STANDARD.md). The English words are
// defaultConfigLabels in @moabualruz/rice-ui-core/config.

/** The wizard takes its accessible name as `aria-label` or `accessibilityLabel` ("Setup"). */
export type WizardProps = AccessibleName & {
  schema: ConfigSchemaResult;
  valuesSchema?: JsonSchemaNode;
  effective: readonly EffectiveEntry[];
  steps: readonly WizardStep[];
  layers?: readonly LayerResolution[];
  validator?: SchemaValidator;
  serverProblems?: readonly ConfigProblem[];
  editLayer?: LayerName;
  /** Changing the storage or key of createDraftStore resets the wizard and loads that draft. Without a store nothing persists. */
  draft?: DraftStore;
  /** Called once with the typed document and the planned changes when the last step is confirmed. */
  onFinish?: (typed: Record<string, unknown>, changes: PlannedChange[]) => void;
  /** Called after the person confirms leaving with unsaved edits. */
  onCancel?: () => void;
  /**
   * Native only: called when the unsaved-changes state changes, for a navigator's own back gesture guard (iOS swipe-back).
   * Ignored on web, where the wizard guards the page itself with beforeunload.
   */
  onDirtyChange?: (confirmLeave: boolean) => void;
  /** Extra content after the changes on the final review, for example the product's apply plan. */
  renderReview?: (context: { changes: PlannedChange[]; typed: Record<string, unknown> }) => ReactNode;
  labels?: Partial<ConfigLabels>;
};
