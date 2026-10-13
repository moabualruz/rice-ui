export type FederationState = 'ok' | 'stale' | 'pending' | 'unavailable' | 'denied' | 'unsupported-version';
export type FederationCount = number | 'unknown';
export type FederationFreshness = {
  schema: 'federation/v1/freshness';
  source: { product: string; instance: string };
  state: 'observed' | 'stale' | 'partial' | 'unavailable';
  observedAt: string | null;
  fetchedAt: string;
  evaluatedAt: string;
  budgetSeconds: number;
  denominator: { unit: string; count: FederationCount };
  count: FederationCount;
  filters: readonly { field: string; value: string }[];
  partial?: { reason: 'source-timeout' | 'scope-filtered' | 'page-limit' | 'source-degraded'; missing?: FederationCount };
};
export type FederationReference = { product: string; kind: string; id: string; digest: string; observedAt: string; version?: string };
export type FederationPending = { product: string; operationId: string; sequence: number; since: string; attempts: number };
export type FederationOwnerLink = {
  product: string;
  label: string;
  object: { kind: string; id: string };
  project: string;
  version: string;
  href: string;
  action?: 'view' | 'manage';
};
export type FederationPanel = {
  schema: 'federation/v1/panel';
  project: string;
  consumed: readonly FederationReference[];
  sources: readonly FederationFreshness[];
  pending: readonly FederationPending[];
  links: readonly FederationOwnerLink[];
};
export type OwnerLinkDescriptor = FederationOwnerLink & { authentication: 'owner' };
export type FederationRow = {
  key: string;
  product: string;
  kind: 'source' | 'reference' | 'delivery';
  label: string;
  state: FederationState;
  count?: FederationCount;
  denominator?: FederationCount;
  unit?: string;
  observedAt?: string | null;
  fetchedAt?: string;
  budgetSeconds?: number;
  partial?: FederationFreshness['partial'];
  digest?: string;
  version?: string;
  attempts?: number;
  filters?: FederationFreshness['filters'];
  link?: OwnerLinkDescriptor;
};
export type FederationView = { rows: readonly FederationRow[]; noSibling: boolean; loading: boolean };
export type FederationLabels = {
  title: string;
  states: Record<FederationState, string>;
  unknown: string;
  empty: string;
  loading: string;
  noSibling: string;
  count: (count: string, denominator: string, unit: string) => string;
  observation: (observed: string, fetched: string, budget: number) => string;
  partial: (reason: string) => string;
  digest: (digest: string) => string;
  version: (version: string) => string;
  attempts: (attempts: number) => string;
  ownerAuthentication: string;
};
export const defaultFederationLabels: FederationLabels = {
  title: 'Linked context',
  states: { ok: 'Observed', stale: 'Stale', pending: 'Pending', unavailable: 'Unavailable', denied: 'Access denied', 'unsupported-version': 'Unsupported version' },
  unknown: 'Unknown',
  empty: 'No linked context',
  loading: 'Loading linked context',
  noSibling: 'No sibling configured',
  count: (count, denominator, unit) => `${count} of ${denominator} ${unit}`,
  observation: (observed, fetched, budget) => `Observed ${observed}; fetched ${fetched}; freshness budget ${budget} seconds`,
  partial: (reason) => `Partial: ${reason}`,
  digest: (digest) => `Digest: ${digest}`,
  version: (version) => `Version: ${version}`,
  attempts: (attempts) => `Delivery attempts: ${attempts}`,
  ownerAuthentication: 'Authenticate with the owning product',
};

export function ownerLink(link: FederationOwnerLink): OwnerLinkDescriptor | undefined {
  try {
    const url = new URL(link.href);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      Array.from(link.href).some((character) => character.charCodeAt(0) <= 32 || character === '?' || character === String.fromCharCode(92))
    )
      return undefined;
    if (!link.product || !link.label || !link.object?.id || !link.object.kind || !link.project || !link.version) return undefined;
    if (link.action !== undefined && link.action !== 'view' && link.action !== 'manage') return undefined;
    return {
      product: link.product,
      label: link.label,
      object: { kind: link.object.kind, id: link.object.id },
      project: link.project,
      version: link.version,
      href: url.href,
      ...(link.action ? { action: link.action } : {}),
      authentication: 'owner',
    };
  } catch {
    return undefined;
  }
}

function sourceState(source: FederationFreshness, now: number): FederationState {
  if (source.state === 'unavailable' || source.schema !== 'federation/v1/freshness') return 'unavailable';
  const fetched = Date.parse(source.fetchedAt);
  const evaluated = Date.parse(source.evaluatedAt);
  const observed = source.observedAt === null ? Number.NaN : Date.parse(source.observedAt);
  if (
    !Number.isFinite(fetched) ||
    !Number.isFinite(evaluated) ||
    !Number.isFinite(observed) ||
    observed > fetched ||
    fetched > evaluated ||
    !Number.isFinite(now) ||
    !Number.isInteger(source.budgetSeconds) ||
    source.budgetSeconds < 1
  )
    return 'unavailable';
  if (source.state === 'partial' || source.state === 'stale' || Math.max(now, evaluated) - fetched > source.budgetSeconds * 1000) return 'stale';
  return source.state === 'observed' ? 'ok' : 'unavailable';
}
const safeCount = (count: FederationCount): FederationCount => (typeof count === 'number' && Number.isSafeInteger(count) && count >= 0 ? count : 'unknown');

export function federationRows(panel: FederationPanel, now = Date.now()): FederationRow[] {
  const states = new Map<string, FederationState>();
  const rank: Record<FederationState, number> = { ok: 0, pending: 1, stale: 2, unavailable: 3, denied: 4, 'unsupported-version': 5 };
  const rows: FederationRow[] = panel.sources.map((source, i) => {
    const state = sourceState(source, now);
    const previous = states.get(source.source.product);
    if (!previous || rank[state] > rank[previous]) states.set(source.source.product, state);
    const available = state !== 'unavailable';
    return {
      key: `source:${i}`,
      kind: 'source',
      product: source.source.product,
      label: source.source.instance,
      state,
      count: available ? safeCount(source.count) : 'unknown',
      denominator: available ? safeCount(source.denominator.count) : 'unknown',
      unit: source.denominator.unit,
      observedAt: available ? source.observedAt : null,
      fetchedAt: source.fetchedAt,
      budgetSeconds: source.budgetSeconds,
      ...(available ? { filters: source.filters, partial: source.partial } : {}),
    };
  });
  for (const [i, reference] of panel.consumed.entries()) {
    const state = states.get(reference.product) ?? 'unavailable';
    const link = panel.links.find(
      (link) =>
        link.product === reference.product &&
        link.project === panel.project &&
        link.object.kind === reference.kind &&
        link.object.id === reference.id &&
        link.version === reference.version,
    );
    rows.push({
      key: `reference:${i}`,
      kind: 'reference',
      label: reference.id,
      product: reference.product,
      state,
      digest: reference.digest,
      version: reference.version,
      observedAt: reference.observedAt,
      ...(link && state !== 'unavailable' ? { link: ownerLink(link) } : {}),
    });
  }
  for (const [i, pending] of panel.pending.entries()) {
    rows.push({
      key: `delivery:${i}`,
      kind: 'delivery',
      product: pending.product,
      label: pending.operationId,
      state: 'pending',
      attempts: pending.attempts,
      observedAt: pending.since,
    });
  }
  return rows;
}

export function federationRowText(row: FederationRow, labels: FederationLabels = defaultFederationLabels): string {
  const parts = [row.product, row.label, labels.states[row.state]];
  if (row.count !== undefined)
    parts.push(
      labels.count(
        row.count === 'unknown' ? labels.unknown : String(row.count),
        row.denominator === undefined || row.denominator === 'unknown' ? labels.unknown : String(row.denominator),
        row.unit ?? '',
      ),
    );
  if (row.fetchedAt !== undefined && row.budgetSeconds !== undefined) parts.push(labels.observation(row.observedAt ?? labels.unknown, row.fetchedAt, row.budgetSeconds));
  if (row.partial) parts.push(labels.partial(row.partial.reason));
  if (row.digest) parts.push(labels.digest(row.digest));
  if (row.version) parts.push(labels.version(row.version));
  if (row.attempts !== undefined) parts.push(labels.attempts(row.attempts));
  return parts.join(', ');
}
