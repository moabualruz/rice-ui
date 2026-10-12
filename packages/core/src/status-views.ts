// The data shapes and default words shared by the web and native status components (ticket rice-ui-v1/19), so the
// two platforms take the same props and say the same thing. Headless: no React, no DOM.
import type { StatusTone } from './status.js';

export type Actor = {
  name: string;
  /** "human", "team", "agent", "service": the product's word. */
  kind?: string;
};

export type AttributionLabels = { owner: string; delegate: string; notReported: string; actedDirectly: string };
export const defaultAttributionLabels: AttributionLabels = {
  owner: 'Accountable owner',
  delegate: 'Executed by',
  notReported: 'Not reported',
  actedDirectly: 'The owner acted directly',
};

export type EvidenceItem = { id: string; label: string; revision?: string; href?: string };

export type EvidenceLabels = { read: string; reliedOn: string; nothingRead: string; nothingReliedOn: string; unread: string };
export const defaultEvidenceLabels: EvidenceLabels = {
  read: 'Evidence read',
  reliedOn: 'Evidence relied on',
  nothingRead: 'Nothing was read',
  nothingReliedOn: 'Nothing was relied on',
  unread: 'Relied on, not read',
};

/** unreadReliance lists the ids relied on but absent from the evidence that was read: a decision should not rest on what nobody saw. */
export function unreadReliance(read: readonly EvidenceItem[], reliedOn: readonly EvidenceItem[]): Set<string> {
  const seen = new Set(read.map((r) => r.id));
  return new Set(reliedOn.filter((r) => !seen.has(r.id)).map((r) => r.id));
}

export type IntegrationLabels = { version: string; scope: string; epoch: string; pending: string; observed: string; notReported: string };
export const defaultIntegrationLabels: IntegrationLabels = {
  version: 'Version',
  scope: 'Scope',
  epoch: 'Permission epoch',
  pending: 'Pending deliveries',
  observed: 'Observed',
  notReported: 'Not reported',
};

/** One status of a StatusMatrix: its own label, tone and word. Detail is any platform content (a string on native). */
export type StatusMatrixItem<Detail = string> = {
  id: string;
  /** The authority or question: "Forge approval", "Policy result", "Coverage". */
  label: string;
  tone: StatusTone;
  /** The product's word for the state. */
  word: string;
  detail?: Detail;
};
