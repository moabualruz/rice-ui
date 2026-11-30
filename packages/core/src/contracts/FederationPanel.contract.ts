import type { FederationLabels, FederationView, OwnerLinkDescriptor } from '../federation.js';

// The FederationPanel contract: the one props type the web (packages/web/src/FederationPanel.tsx) and native
// (packages/native/src/FederationPanel.tsx) renderers both take (docs/STANDARD.md). The English words are
// defaultFederationLabels in @moabualruz/rice-ui-core/federation.

export type FederationPanelProps = {
  view: FederationView;
  /** Names the panel. */
  label?: string;
  labels?: FederationLabels;
  /** Called with the owner-authenticated link descriptor; the panel never navigates or carries credentials itself. */
  onOpenOwner?: (link: OwnerLinkDescriptor) => void;
};
