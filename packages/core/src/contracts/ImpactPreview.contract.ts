import type { ImpactAdvice, ImpactBlocker, ImpactCategory, ImpactLabels } from '../explain.js';

// The ImpactPreview contract: the one props type the web (packages/web/src/graph/ImpactPreview.tsx) and native
// (packages/native/src/graph/ImpactPreview.tsx) renderers both take (docs/STANDARD.md). The English words are
// defaultImpactLabels in @moabualruz/rice-ui-core/graph.

export type ImpactPreviewProps = {
  title?: string;
  categories: readonly ImpactCategory[];
  blockedBy?: readonly ImpactBlocker[];
  advice?: readonly ImpactAdvice[];
  /** Called when the person confirms. The preview never performs the change. */
  onConfirm: () => void;
  onCancel?: () => void;
  /** The confirm button's word ("Delete the source"); default "Confirm". */
  confirmLabel?: string;
  /** When set, this text must be typed exactly before the button works ("DELETE"). */
  phrase?: string;
  /** Draws the confirm button as the danger variant. */
  danger?: boolean;
  labels?: Partial<ImpactLabels>;
};
