// Shared contracts of the editor components (docs/STANDARD.md): one props type per component, taken by both the web
// and the native renderer. Headless: no platform import and no JSX.

export { type DecisionAuthoringLabels, type DecisionAuthoringProps, defaultDecisionAuthoringLabels } from './DecisionAuthoring.contract.js';
export type { WorkflowAuthoringLabels, WorkflowAuthoringProps, WorkflowAuthoringTools } from './WorkflowAuthoring.contract.js';
export { defaultWorkflowAuthoringLabels } from './WorkflowAuthoring.contract.js';
