import type { WorkflowAuthoringLabels } from '@moabualruz/rice-ui-core/contracts';
import type { WorkflowEditor } from '../workflow/controller.js';
import type { NameMap } from '../workflow/names.js';
import type { WorkflowNode } from '../workflow/types.js';

// The WorkflowAuthoring contract: the one props type the web (packages/editors/src/web/WorkflowAuthoring.tsx) and native
// (packages/editors/src/native/WorkflowAuthoring.tsx) renderers both take. Its words are the `workflowAuthoring.*` keys
// of the kit catalog (English defaults in @moabualruz/rice-ui-core/contracts). A renderer may not add, drop or retype a
// prop (docs/STANDARD.md).

export { defaultWorkflowAuthoringLabels } from '@moabualruz/rice-ui-core/contracts';
export type { WorkflowAuthoringLabels };

/** The supported construct set of the host's profile. Defaults to the editors package helpers. */
export type WorkflowAuthoringTools = {
  constructKinds: readonly WorkflowNode['kind'][];
  constructForm: (kind: WorkflowNode['kind'], id: string) => unknown;
  routesFor: (node: WorkflowNode) => readonly string[];
};

export type WorkflowAuthoringProps = {
  /** The document owner. Every edit, save, simulation and inspection goes through it. */
  editor: WorkflowEditor;
  tools?: WorkflowAuthoringTools;
  /** Receives the exported authoring package (canonical JSON). Without it the export action is disabled. */
  onExport?: (content: string) => void;
  /** comfortable (default) or compact spacing. */
  density?: 'comfortable' | 'compact';
  labels?: Partial<WorkflowAuthoringLabels>;
  /** Display names of property fields, finite choices and construct kinds; English by default. */
  fieldNames?: NameMap;
  choiceNames?: NameMap;
  constructNames?: NameMap;
  /** Native: true while a canvas gesture owns the touch, so an enclosing scroll view can pause. Web ignores it. */
  onGestureOwnership?: (active: boolean) => void;
};
