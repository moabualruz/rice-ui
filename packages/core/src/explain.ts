// The explain and impact models (ticket rice-ui-v1/22), headless. ExplainTree shows a cause chain: why a value won (the
// resolver's "which layer won", CB-03), why a view was invalidated (HYP-1), why a capability was downgraded (CB-23). Each node
// carries its status, its source, its revision and its permission epoch, and a source nobody could name is shown as unknown,
// never left blank. ImpactPreview shows what a change would touch before it happens (source deletion, HYP-2; a binding migration,
// CB-03; retiring generations, CB-05): counts per category, what blocks it, and a confirm gate. Both are products' data; this
// module names no product term.

import { formatRatio, type RatioLabels, type StatusTone } from './status.js';

export type ExplainNode = {
  id: string;
  label: string;
  status: StatusTone;
  /** The word for the status in the product's language ("won", "overridden", "stale"). */
  statusLabel: string;
  /** Where the fact came from. undefined means the source is not known, and the viewer says so. */
  source?: string | null;
  revision?: string;
  /** The permission epoch the fact was read under; a fact read under an older epoch may no longer be allowed. */
  permissionEpoch?: string | number;
  detail?: string;
  children?: ExplainNode[];
};

export type ExplainLabels = {
  /** "Source: gateway" */
  source: (source: string) => string;
  unknownSource: string;
  revision: (revision: string) => string;
  epoch: (epoch: string) => string;
  unknownRevision: string;
  unknownEpoch: string;
  /** "3 causes" */
  causes: (count: number) => string;
  expand: string;
  collapse: string;
  empty: string;
};

export const defaultExplainLabels: ExplainLabels = {
  source: (source) => `Source: ${source}`,
  unknownSource: 'Source: unknown',
  revision: (revision) => `Revision ${revision}`,
  epoch: (epoch) => `Permission epoch ${epoch}`,
  unknownRevision: 'Revision: unknown',
  unknownEpoch: 'Permission epoch: unknown',
  causes: (count) => `${count} ${count === 1 ? 'cause' : 'causes'}`,
  expand: 'Expand',
  collapse: 'Collapse',
  empty: 'Nothing to explain',
};

/** explainFacts lists the facts of a node as text, always the same four in the same order, with unknown said as unknown. */
export function explainFacts(node: ExplainNode, labels: ExplainLabels = defaultExplainLabels): string[] {
  const facts = [node.statusLabel];
  facts.push(node.source === undefined || node.source === null || node.source === '' ? labels.unknownSource : labels.source(node.source));
  facts.push(node.revision === undefined || node.revision === '' ? labels.unknownRevision : labels.revision(node.revision));
  facts.push(node.permissionEpoch === undefined || node.permissionEpoch === '' ? labels.unknownEpoch : labels.epoch(String(node.permissionEpoch)));
  return facts;
}

/** describeExplainNode is the accessible name of a node: the label, then its four facts, then the number of causes below it. */
export function describeExplainNode(node: ExplainNode, labels: ExplainLabels = defaultExplainLabels): string {
  const parts = [node.label, ...explainFacts(node, labels)];
  const children = node.children?.length ?? 0;
  if (children > 0) parts.push(labels.causes(children));
  return parts.join(', ');
}

export type ExplainRow = { node: ExplainNode; depth: number; expandable: boolean; expanded: boolean; index: number; size: number };

/**
 * flattenExplain lists the rows of a tree that are showing, in reading order, for a tree list that has no tree widget (native).
 * A node is expanded when its id is in `expanded`; with `defaultOpen` every node starts expanded.
 */
export function flattenExplain(nodes: readonly ExplainNode[], expanded: ReadonlySet<string>, depth = 0, out: ExplainRow[] = []): ExplainRow[] {
  nodes.forEach((node, index) => {
    const expandable = (node.children?.length ?? 0) > 0;
    const open = expandable && expanded.has(node.id);
    out.push({ node, depth, expandable, expanded: open, index, size: nodes.length });
    if (open) flattenExplain(node.children as ExplainNode[], expanded, depth + 1, out);
  });
  return out;
}

/** allExplainIds is every node id of a tree, for a product that wants it open from the start. */
export function allExplainIds(nodes: readonly ExplainNode[]): Set<string> {
  const ids = new Set<string>();
  const walk = (list: readonly ExplainNode[]) => {
    for (const n of list) {
      ids.add(n.id);
      if (n.children) walk(n.children);
    }
  };
  walk(nodes);
  return ids;
}

// ---- impact ----

export type ImpactCategory = {
  id: string;
  label: string;
  /** How many things of this kind the change touches. undefined or null means nobody counted: it is shown as unknown, never as zero. */
  count?: number | null;
};

export type ImpactBlocker = { id: string; label: string; reason: string };

export type ImpactAdvice = {
  id: string;
  label: string;
  /** How many of the total are relevant to the change; undefined is unknown. */
  relevant?: number;
  /** The denominator; undefined is unknown, and the advice then shows no percent. */
  total?: number;
};

export type ImpactSummary = {
  /** The sum of the counted categories. */
  counted: number;
  /** Categories nobody counted. */
  unknown: string[];
  /** Categories counted as zero (an observed zero). */
  none: string[];
  /** True when nothing blocks the change. */
  canConfirm: boolean;
};

export function summarizeImpact(categories: readonly ImpactCategory[], blockers: readonly ImpactBlocker[]): ImpactSummary {
  let counted = 0;
  const unknown: string[] = [];
  const none: string[] = [];
  for (const c of categories) {
    if (c.count === undefined || c.count === null || !Number.isFinite(c.count)) unknown.push(c.id);
    else {
      counted += Math.max(0, c.count);
      if (c.count === 0) none.push(c.id);
    }
  }
  return { counted, unknown, none, canConfirm: blockers.length === 0 };
}

export type ImpactLabels = {
  title: string;
  /** "12 affected" or "Unknown" */
  count: (category: ImpactCategory) => string;
  unknownCount: string;
  blockedBy: string;
  noBlockers: string;
  /** "3 things will change; 1 category was not counted." */
  summary: (counted: number, unknownCategories: number) => string;
  advice: string;
  /** "7 relevant, total unknown": an unknown denominator is said, and no percent is made up. */
  adviceUnknownTotal: (relevant: number) => string;
  adviceUnknown: string;
  acknowledge: string;
  confirm: string;
  cancel: string;
  blockedNote: string;
  /** "Type DELETE to confirm" */
  typePhrase: (phrase: string) => string;
};

export const defaultImpactLabels: ImpactLabels = {
  title: 'Impact',
  count: (category) => (category.count === undefined || category.count === null ? 'Unknown' : `${category.count}`),
  unknownCount: 'Unknown',
  blockedBy: 'Blocked by',
  noBlockers: 'Nothing blocks this change.',
  summary: (counted, unknownCategories) =>
    `${counted} ${counted === 1 ? 'thing' : 'things'} counted${unknownCategories > 0 ? `; ${unknownCategories} ${unknownCategories === 1 ? 'category was' : 'categories were'} not counted` : ''}.`,
  advice: 'Relevance advice',
  adviceUnknownTotal: (relevant) => `${relevant} relevant, total unknown`,
  adviceUnknown: 'Relevance unknown',
  acknowledge: 'I understand what this changes',
  confirm: 'Confirm',
  cancel: 'Cancel',
  blockedNote: 'Resolve the blockers to continue.',
  typePhrase: (phrase) => `Type ${phrase} to confirm`,
};

/** adviceText is "7 of 12 (58%)" when both numbers were counted; an unknown denominator or an unknown numerator is said, never turned into a percent. */
export function adviceText(
  advice: ImpactAdvice,
  labels: Pick<ImpactLabels, 'adviceUnknownTotal' | 'adviceUnknown'> = defaultImpactLabels,
  ratioLabels: Partial<RatioLabels> = {},
): string {
  if (advice.relevant === undefined) return labels.adviceUnknown;
  if (advice.total === undefined) return labels.adviceUnknownTotal(advice.relevant);
  return formatRatio({ numerator: advice.relevant, denominator: advice.total }, ratioLabels).text;
}

/** impactIdentity names what a person confirms: an acknowledgement given for one identity does not count for another. */
export function impactIdentity(input: { title?: string; categories: readonly ImpactCategory[]; confirmLabel?: string; phrase?: string }): string {
  return JSON.stringify([input.title, input.categories.map((c) => [c.id, c.label, c.count ?? null]), input.confirmLabel, input.phrase]);
}

/** canConfirmImpact is the confirm gate: nothing blocks, the acknowledgement is given and, when a phrase is required, it was typed exactly. */
export function canConfirmImpact(input: { blockers: readonly ImpactBlocker[]; acknowledged: boolean; phrase?: string; typed?: string }): boolean {
  if (input.blockers.length > 0 || !input.acknowledged) return false;
  return input.phrase === undefined || input.typed === input.phrase;
}
