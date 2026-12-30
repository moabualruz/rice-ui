import { type DependencyList, useEffect, useRef, useState } from 'react';

import { type FederationPanel, type FederationState, type FederationView, federationRows } from './federation.js';
import { type Session, sessionBlocked } from './session.js';
import { toMs } from './status.js';
import { MAX_TIMER_MS } from './timer.js';
import { useLoad, useSessionSnapshot } from './useLoad.js';

export type FederationRead = (request: { method: 'GET'; path: '/api/v1/discovery' | '/api/v1/scope' | '/api/v1/panel'; project: string }) => Promise<unknown>;
export class FederationReadError extends Error {
  readonly status: number;
  constructor(readonly state: Exclude<FederationState, 'ok' | 'pending'>) {
    super(state);
    this.name = 'FederationReadError';
    this.status = state === 'denied' ? 403 : state === 'stale' ? 409 : state === 'unsupported-version' ? 426 : 503;
  }
}
const object = (value: unknown): Record<string, unknown> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new FederationReadError('unavailable');
  return value as Record<string, unknown>;
};
const strings = (value: Record<string, unknown>, fields: readonly string[]) => fields.every((field) => typeof value[field] === 'string' && value[field] !== '');
const array = (value: unknown): unknown[] => {
  if (!Array.isArray(value)) throw new FederationReadError('unavailable');
  return value;
};

export function readPanelRecord(value: unknown, project: string): FederationPanel {
  const panel = object(value);
  if (panel.schema !== 'federation/v1/panel') throw new FederationReadError('unsupported-version');
  if (panel.project !== project) throw new FederationReadError('denied');
  const consumed = array(panel.consumed).map((value) => {
    const item = object(value);
    if (
      !strings(item, ['product', 'kind', 'id', 'digest', 'observedAt']) ||
      !/^sha256:[0-9a-f]{64}$/u.test(String(item.digest)) ||
      toMs(String(item.observedAt)) === undefined ||
      (item.version !== undefined && !strings(item, ['version']))
    )
      throw new FederationReadError('unavailable');
    return {
      product: item.product as string,
      kind: item.kind as string,
      id: item.id as string,
      digest: item.digest as string,
      observedAt: item.observedAt as string,
      ...(item.version === undefined ? {} : { version: item.version as string }),
    };
  });
  const sources = array(panel.sources).map((value) => {
    const item = object(value);
    const source = object(item.source);
    const denominator = object(item.denominator);
    if (
      item.schema !== 'federation/v1/freshness' ||
      !strings(source, ['product', 'instance']) ||
      !strings(item, ['fetchedAt', 'evaluatedAt']) ||
      !strings(denominator, ['unit']) ||
      !['observed', 'stale', 'partial', 'unavailable'].includes(String(item.state)) ||
      (item.observedAt !== null && typeof item.observedAt !== 'string') ||
      typeof item.budgetSeconds !== 'number'
    )
      throw new FederationReadError('unavailable');
    const count = (value: unknown) => value === 'unknown' || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);
    if (!count(item.count) || !count(denominator.count)) throw new FederationReadError('unavailable');
    const filters = array(item.filters).map((value) => {
      const filter = object(value);
      if (!strings(filter, ['field']) || typeof filter.value !== 'string') throw new FederationReadError('unavailable');
      return { field: filter.field as string, value: filter.value };
    });
    let partial: FederationPanel['sources'][number]['partial'];
    if (item.state === 'partial') {
      const info = object(item.partial);
      if (!['source-timeout', 'scope-filtered', 'page-limit', 'source-degraded'].includes(String(info.reason)) || (info.missing !== undefined && !count(info.missing)))
        throw new FederationReadError('unavailable');
      partial = { reason: info.reason as NonNullable<typeof partial>['reason'], ...(info.missing === undefined ? {} : { missing: info.missing as number | 'unknown' }) };
    } else if (item.partial !== undefined) throw new FederationReadError('unavailable');
    return {
      schema: 'federation/v1/freshness' as const,
      source: { product: source.product as string, instance: source.instance as string },
      state: item.state as FederationPanel['sources'][number]['state'],
      observedAt: item.observedAt as string | null,
      fetchedAt: item.fetchedAt as string,
      evaluatedAt: item.evaluatedAt as string,
      budgetSeconds: item.budgetSeconds,
      count: item.count as number | 'unknown',
      denominator: { unit: denominator.unit as string, count: denominator.count as number | 'unknown' },
      filters,
      ...(partial ? { partial } : {}),
    };
  });
  const pending = array(panel.pending).map((value) => {
    const item = object(value);
    if (
      !strings(item, ['product', 'operationId', 'since']) ||
      toMs(String(item.since)) === undefined ||
      !Number.isSafeInteger(item.sequence) ||
      (item.sequence as number) < 0 ||
      !Number.isSafeInteger(item.attempts) ||
      (item.attempts as number) < 0
    )
      throw new FederationReadError('unavailable');
    return {
      product: item.product as string,
      operationId: item.operationId as string,
      since: item.since as string,
      sequence: item.sequence as number,
      attempts: item.attempts as number,
    };
  });
  const links = array(panel.links).map((value) => {
    const item = object(value);
    const target = object(item.object);
    if (
      !strings(item, ['product', 'label', 'project', 'version', 'href']) ||
      !strings(target, ['kind', 'id']) ||
      (item.action !== undefined && item.action !== 'view' && item.action !== 'manage')
    )
      throw new FederationReadError('unavailable');
    return {
      product: item.product as string,
      label: item.label as string,
      project: item.project as string,
      version: item.version as string,
      href: item.href as string,
      object: { kind: target.kind as string, id: target.id as string },
      ...(item.action ? { action: item.action as 'view' | 'manage' } : {}),
    };
  });
  return { schema: 'federation/v1/panel', project, consumed, sources, pending, links };
}

export async function loadFederationPanel(read: FederationRead, project: string, permissionEpoch: number): Promise<FederationPanel> {
  const discovery = object(await read({ method: 'GET', path: '/api/v1/discovery', project }));
  if (discovery.schema !== 'federation/v1/discovery') throw new FederationReadError('unsupported-version');
  const api = object(object(discovery.contracts).api);
  if (typeof api.min !== 'string' || typeof api.max !== 'string' || !/^1\./u.test(api.min) || !/^1\./u.test(api.max)) throw new FederationReadError('unsupported-version');
  const scope = object(await read({ method: 'GET', path: '/api/v1/scope', project }));
  if (scope.schema !== 'federation/v1/scope' || object(scope.scope).project !== project) throw new FederationReadError('denied');
  if (scope.aclEpoch !== permissionEpoch) throw new FederationReadError('stale');
  return readPanelRecord(await read({ method: 'GET', path: '/api/v1/panel', project }), project);
}

export type FederationPanelOptions = {
  project: string;
  product: string;
  permissionEpoch: number;
  read?: FederationRead;
  local?: FederationPanel;
  session?: Session;
  reload?: DependencyList;
  now?: number;
};

export function useFederationPanel({ project, product, permissionEpoch, read, local, session, reload = [], now }: FederationPanelOptions): FederationView {
  const snapshot = useSessionSnapshot(session);
  const blocked = sessionBlocked(session) || (!!session && snapshot.state !== 'authenticated');
  const [clock, setClock] = useState(Date.now);
  const evaluatedAt = now ?? clock;
  const localBinding = useRef({ local, permissionEpoch, session, sessionEpoch: snapshot.epoch });
  if (localBinding.current.local !== local) localBinding.current = { local, permissionEpoch, session, sessionEpoch: snapshot.epoch };
  const localCurrent = localBinding.current.permissionEpoch === permissionEpoch && localBinding.current.session === session && localBinding.current.sessionEpoch === snapshot.epoch;
  const load = useLoad(
    () => (read && !blocked ? loadFederationPanel(read, project, permissionEpoch) : undefined),
    [read, project, permissionEpoch, ...reload],
    false,
    [read, project, permissionEpoch],
    { session, isRetryable: () => false },
  );
  const record = read ? load.data : local;
  useEffect(() => {
    if (now !== undefined || blocked || !record) return;
    const deadlines = record.sources
      .filter((source) => source.state === 'observed')
      .map((source) => (toMs(source.fetchedAt) ?? Number.NaN) + source.budgetSeconds * 1000 + 1)
      .filter((deadline) => Number.isFinite(deadline) && deadline > clock);
    if (deadlines.length === 0) return;
    const timer = setTimeout(() => setClock(Date.now()), Math.min(MAX_TIMER_MS, Math.max(0, Math.min(...deadlines) - Date.now())));
    return () => clearTimeout(timer);
  }, [record, now, clock, blocked]);
  const state =
    blocked || (!read && local && !localCurrent) || load.loadError?.status === 401 || load.loadError?.status === 403
      ? 'denied'
      : load.loadError?.status === 426
        ? 'unsupported-version'
        : load.loadError?.status === 409
          ? 'stale'
          : load.error
            ? 'unavailable'
            : undefined;
  if (state)
    return { rows: [{ key: 'source:failure', product, label: product, kind: 'source', state, count: 'unknown', denominator: 'unknown' }], noSibling: !read, loading: false };
  if (!read) return { rows: local && local.project === project ? federationRows(local, evaluatedAt) : [], noSibling: true, loading: false };
  return { rows: load.data ? federationRows(load.data, evaluatedAt) : [], noSibling: false, loading: !load.data };
}
