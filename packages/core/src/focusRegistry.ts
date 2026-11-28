import { createContext, createElement, type ReactNode, useContext, useEffect, useMemo, useRef } from 'react';

// Focus requests and restoration by a stable identity (ported from the AirFVR kit). A field registers a private focus
// function under its `focusId`; callers only name the field or row. A request for a target that is not mounted yet (a
// recycled or off-screen list row, a field behind a closed section) waits until that identity registers. Headless: React
// context only, no platform import and no JSX.

export type FocusTarget = { focus(): void };

export type FocusRegistry = {
  /** Registers a target; the returned function unregisters it (only if it is still the registered one). */
  register(id: string, target: FocusTarget): () => void;
  /** Focuses now when mounted, otherwise remembers the request. True when it focused now. */
  request(id: string): boolean;
  /**
   * Restores focus after an overlay closes: the target, else the fallback, else any mounted survivor. It never queues a
   * delayed focus, so an opener that was deleted cannot steal focus when its identity reappears later.
   */
  restore(id: string, fallbackId?: string): string | null;
  /** The identity a request is waiting for, or null. */
  pending(): string | null;
  isRegistered(id: string): boolean;
};

export function createFocusRegistry(): FocusRegistry {
  const targets = new Map<string, FocusTarget>();
  let waiting: string | null = null;
  return {
    register(id, target) {
      targets.set(id, target);
      if (waiting === id) {
        waiting = null;
        target.focus();
      }
      return () => {
        if (targets.get(id) === target) targets.delete(id);
      };
    },
    request(id) {
      const target = targets.get(id);
      if (target) {
        waiting = null;
        target.focus();
        return true;
      }
      waiting = id;
      return false;
    },
    restore(id, fallbackId) {
      waiting = null;
      const survivor = targets.has(id) ? id : fallbackId !== undefined && targets.has(fallbackId) ? fallbackId : targets.keys().next().value;
      if (survivor === undefined) return null;
      targets.get(survivor)?.focus();
      return survivor;
    },
    pending: () => waiting,
    isRegistered: (id) => targets.has(id),
  };
}

const FocusContext = createContext<FocusRegistry | null>(null);

/** FocusRegistryProvider gives the fields below it one registry; without `registry` it makes its own. */
export function FocusRegistryProvider({ registry, children }: { registry?: FocusRegistry; children?: ReactNode }) {
  const value = useMemo(() => registry ?? createFocusRegistry(), [registry]);
  return createElement(FocusContext.Provider, { value }, children);
}

/** useFocusRegistry returns the nearest registry, or null outside a provider. */
export function useFocusRegistry(): FocusRegistry | null {
  return useContext(FocusContext);
}

/**
 * useFocusTarget registers `focus` under `id` while mounted. It does nothing without an id or outside a provider, so a
 * field that takes an optional `focusId` calls it unconditionally.
 */
export function useFocusTarget(id: string | undefined, focus: () => void): void {
  const registry = useContext(FocusContext);
  const latest = useRef(focus);
  latest.current = focus;
  useEffect(() => {
    if (!registry || id === undefined) return;
    return registry.register(id, { focus: () => latest.current() });
  }, [registry, id]);
}
