import { useEffect, useRef, useState, type DependencyList } from 'react';

import { isLiveConnected, isMachineHealthPath, subscribeLiveMessages } from './live';
import type { WatchMessage } from './api';

function patchMachineHealthField(row: Record<string, unknown>, path: string, change: { old: unknown; new: unknown }) {
  const [container, field] = path.split('.');
  if (!isMachineHealthPath(path)) return row;

  const before = row[container];
  const values = before && typeof before === 'object' && !Array.isArray(before) ? before as Record<string, unknown> : {};
  const hasField = Object.hasOwn(values, field);
  if (hasField ? !Object.is(values[field], change.old) : change.old !== null && change.old !== undefined) return row;
  if (change.new === null) {
    if (!hasField) return row;
    const nextValues = { ...values };
    delete nextValues[field];
    return { ...row, [container]: nextValues };
  }
  return { ...row, [container]: { ...values, [field]: change.new } };
}

export function applyPushedChanges<T>(data: T, event: WatchMessage): T {
  if (!event.changes || Object.keys(event.changes).length === 0) return data;

  const errorBudgetChange = (value: unknown) => {
    if (!value || typeof value !== 'object') return undefined;
    const row = value as Record<string, unknown>;
    if (typeof row.target !== 'string') return undefined;
    const changes = event.changes?.[row.target];
    const budget = changes?.['health.errorBudget'];
    const sampleTime = changes?.['healthObservedAt.errorBudget'];
    if (!budget || !Object.is(row.remaining, budget.old)) return undefined;
    if (sampleTime && row.sampleTimeStatus !== 'invalid' && !Object.is(row.observedAt ?? null, sampleTime.old)) return undefined;
    return { budget, sampleTime };
  };

  const visit = (value: unknown): unknown => {
    if (Array.isArray(value)) {
      let next: unknown[] | null = null;
      let removed = 0;
      value.forEach((child, i) => {
        if (errorBudgetChange(child)?.budget.new === null) {
          next ??= value.slice();
          next.splice(i - removed, 1);
          removed++;
          return;
        }
        const patched = visit(child);
        if (patched !== child) {
          next ??= value.slice();
          next[i - removed] = patched;
        }
      });
      return next ?? value;
    }
    if (!value || typeof value !== 'object') return value;
    const current = value as Record<string, unknown>;
    let next = current;
    const budgetChange = errorBudgetChange(current);
    if (budgetChange && typeof budgetChange.budget.new === 'number' && Number.isFinite(budgetChange.budget.new)) {
      next = { ...current, remaining: budgetChange.budget.new };
      if (budgetChange.sampleTime && (budgetChange.sampleTime.new === null || typeof budgetChange.sampleTime.new === 'string')) {
        const observedAt = budgetChange.sampleTime.new;
        const sampleTimeStatus = observedAt === null
          ? 'missing'
          : Number.isFinite(Date.parse(observedAt)) ? 'valid' : 'invalid';
        next = { ...next, observedAt: sampleTimeStatus === 'valid' ? observedAt : undefined, sampleTimeStatus };
      }
    }
    const machine = current.machine;
    const machineId = machine && typeof machine === 'object' ? (machine as Record<string, unknown>).id : undefined;
    const machineChanges = typeof machineId === 'string' ? event.changes?.[machineId] : undefined;
    if (machineChanges) {
      for (const [path, change] of Object.entries(machineChanges)) {
        const patched = patchMachineHealthField(next, path, change);
        if (patched !== next) next = patched;
      }
    }
    const id = typeof current.id === 'string' ? current.id : '';
    const changes = event.changes?.[id];
    if (changes) {
      for (const [key, change] of Object.entries(changes)) {
        if (Object.hasOwn(current, key) && Object.is(current[key], change.old)) {
          if (next === current) next = { ...current };
          next[key] = change.new;
        }
      }
    }
    for (const [key, child] of Object.entries(current)) {
      const patched = visit(child);
      if (patched !== child) {
        if (next === current) next = { ...current };
        next[key] = patched;
      }
    }
    return next;
  };

  return visit(data) as T;
}

type PendingDeltas = { events: WatchMessage[]; overflowed: boolean };
const maxPendingDeltas = 256;
const firstRetryDelayMs = 500;
const maxRetryDelayMs = 30_000;

function isRetryableLoadError(error: unknown) {
  if (error instanceof TypeError) return true;
  if (!(error instanceof Error)) return false;
  if ('retryable' in error && error.retryable === false) return false;
  const status = /(?:failed:\s*|failed\s+)(\d{3})\b/i.exec(error.message)?.[1];
  if (!status) return false;
  const code = Number(status);
  return code === 408 || code === 429 || code >= 500;
}

// useLoad runs load whenever deps change. Without keep it shows only the latest request's answer (a
// slow reply for an old id or scope never lands) and the loading state until it arrives. keep is for
// live refreshes of the same query: the previous data stays on screen while a refetch is in flight,
// and any answer newer than the one shown replaces it, so refetches faster than answers (a busy stream)
// never starve the view; an answer older than the one shown is still dropped. load returning undefined
// skips the fetch (nothing to load yet). queryDeps separates query identity from reload dependencies;
// by default every dependency change replaces the query and clears its data.
export function useLoad<T>(load: () => Promise<T> | undefined, deps: DependencyList, keep = false, queryDeps: DependencyList = deps) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reconcile, setReconcile] = useState(0);
  const [retry, setRetry] = useState(0);
  const currentData = useRef<T | null>(null);
  const pendingDeltas = useRef(new Map<number, PendingDeltas>());
  const liveEventVersion = useRef(0);
  const lastRequestEventVersion = useRef(0);
  const retryDelay = useRef(firstRetryDelayMs);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const automaticRetryDeps = useRef<DependencyList | null>(null);
  const mounted = useRef(false);
  const asked = useRef(0); // requests started
  const shown = useRef(0); // the request whose answer is on screen
  const currentQuery = useRef(queryDeps.slice());
  const queryVersion = useRef(0);
  const sameQuery = currentQuery.current.length === queryDeps.length && currentQuery.current.every((dep, i) => Object.is(dep, queryDeps[i]));

  // Patch loaded data immediately, and retain bounded deltas for snapshots already in flight. This
  // avoids cancelling slow or unrelated requests while still preventing an old snapshot from losing a push.
  useEffect(() => {
    mounted.current = true;
    const unsubscribe = subscribeLiveMessages((event) => {
      liveEventVersion.current++;
      if (!event.changes || Object.keys(event.changes).length === 0) return;
      for (const pending of pendingDeltas.current.values()) {
        if (pending.events.length < maxPendingDeltas) pending.events.push(event);
        else pending.overflowed = true;
      }
      const current = currentData.current;
      if (current === null) return;
      const next = applyPushedChanges(current, event);
      if (next === current) return;
      currentData.current = next;
      setData(next);
    });
    return () => {
      mounted.current = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!sameQuery) {
      currentQuery.current = queryDeps.slice();
      queryVersion.current++;
      pendingDeltas.current.clear();
      retryDelay.current = firstRetryDelayMs;
      currentData.current = null;
      setData(null);
    }
    const requestQuery = queryVersion.current;
    const n = ++asked.current;
    const retryDeps = automaticRetryDeps.current;
    const isAutomaticRetry = sameQuery && retryDeps !== null && retryDeps.length === deps.length && retryDeps.every((dep, i) => Object.is(dep, deps[i]));
    automaticRetryDeps.current = null;
    const requestEventVersion = liveEventVersion.current;
    const eventInvalidated = requestEventVersion > lastRequestEventVersion.current;
    lastRequestEventVersion.current = liveEventVersion.current;
    retryTimer.current = undefined;
    if (!keep) {
      currentData.current = null;
      setData(null);
    }
    setError(null);
    pendingDeltas.current.set(n, { events: [], overflowed: false });
    const request = load();
    if (!request) {
      pendingDeltas.current.delete(n);
      return;
    }
    request
      ?.then((d) => {
        const pending = pendingDeltas.current.get(n);
        pendingDeltas.current.delete(n);
        if (!mounted.current || requestQuery !== queryVersion.current) return;
        if (pending?.overflowed) {
          if (n === asked.current) retryDelay.current = firstRetryDelayMs;
          if (n === asked.current) setReconcile((value) => value + 1);
          return;
        }
        if (!(n === asked.current || (keep && n > shown.current))) return;
        if (n === asked.current) retryDelay.current = firstRetryDelayMs;
        const next = (pending?.events ?? []).reduce((current, event) => applyPushedChanges(current, event), d);
        shown.current = n;
        currentData.current = next;
        setData(next);
      })
      .catch((e) => {
        pendingDeltas.current.delete(n);
        if (!mounted.current || requestQuery !== queryVersion.current || n !== asked.current) return;
        setError(String(e));
        if (!isRetryableLoadError(e) || (!isAutomaticRetry && isLiveConnected() && liveEventVersion.current <= requestEventVersion && !eventInvalidated)) return;
        lastRequestEventVersion.current = liveEventVersion.current;
        const delay = retryDelay.current;
        retryDelay.current = Math.min(delay * 2, maxRetryDelayMs);
        retryTimer.current = setTimeout(() => {
          retryTimer.current = undefined;
          if (!mounted.current || requestQuery !== queryVersion.current || n !== asked.current) return;
          automaticRetryDeps.current = deps.slice();
          setRetry((value) => value + 1);
        }, delay);
      });
    return () => {
      clearTimeout(retryTimer.current);
    };
  }, [...deps, ...queryDeps, reconcile, retry]);

  return { data: sameQuery ? data : null, error: sameQuery ? error : null };
}
