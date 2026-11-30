import type { DecisionAuthoringLabels } from '@moabualruz/rice-ui-core/i18n';
import type { DecisionEditorApi } from '../decision/authoring.js';

// The DecisionAuthoring contract: the one props type the web (src/web/DecisionAuthoring.tsx) and native
// (src/native/DecisionAuthoring.tsx) renderers both take (docs/STANDARD.md). The English words are
// defaultDecisionAuthoringLabels of @moabualruz/rice-ui-core/i18n, keyed `decisionAuthoring.<word>` in the kit catalog.

export { type DecisionAuthoringLabels, defaultDecisionAuthoringLabels } from '@moabualruz/rice-ui-core/i18n';

export type DecisionAuthoringProps = {
  /** The headless document owner (DecisionEditor of @moabualruz/rice-ui-editors). */
  editor: DecisionEditorApi;
  /** compact tightens the spacing for dense staff screens. */
  density?: 'comfortable' | 'compact';
  /** Receives the exact canonical model text when the person exports it (a web host may offer a download). */
  onExport?: (text: string) => void;
  /**
   * Native: true while a touch is inside the rule table, so an enclosing scroll view can yield its gesture. Web ignores
   * it (the browser owns nested scrolling).
   */
  onGestureOwnership?: (active: boolean) => void;
  labels?: Partial<DecisionAuthoringLabels>;
};
