import { useEffect, useRef } from 'react';

import type { Direction } from './i18n.js';

// Back ownership (docs/navigation.md). One Back request (the Android back button, the iOS edge swipe, an in-app Back
// control) reaches exactly one owner: the newest open overlay or menu first, and a protected draft (unsaved work that
// asks before it is discarded) only when nothing is in front of it. With no owner the product navigates. Headless:
// React hooks only, no platform import.

export type BackOwnerKind = 'overlay' | 'menu' | 'protected-draft';

export type BackOwners = {
  /** Reserve Back for an owner; returns the release function. */
  reserve(kind: BackOwnerKind, onBack: () => void): () => void;
  /** True while an overlay or menu owns Back. */
  hasForeground(): boolean;
  /** True while any owner, a protected draft included, owns Back. */
  hasOwner(): boolean;
  /** Hands Back to the foreground owner; false when there is none. */
  dispatch(): boolean;
};

export function createBackOwners(): BackOwners {
  const owners = new Map<symbol, { kind: BackOwnerKind; onBack: () => void; sequence: number }>();
  let sequence = 0;
  const rank = (kind: BackOwnerKind) => (kind === 'protected-draft' ? 0 : 1);
  const foreground = () => [...owners.values()].sort((a, b) => rank(b.kind) - rank(a.kind) || b.sequence - a.sequence)[0];
  return {
    reserve(kind, onBack) {
      const identity = Symbol(kind);
      owners.set(identity, { kind, onBack, sequence: sequence++ });
      return () => {
        owners.delete(identity);
      };
    },
    hasForeground: () => [...owners.values()].some((owner) => owner.kind !== 'protected-draft'),
    hasOwner: () => owners.size > 0,
    dispatch() {
      const owner = foreground();
      if (!owner) return false;
      owner.onBack();
      return true;
    },
  };
}

/** The app-wide Back owners the kit overlays reserve. */
export const backOwners: BackOwners = createBackOwners();

/**
 * requestBack is the in-app Back seam: an owner takes the request, otherwise navigate runs. It returns true when the
 * product navigated.
 */
export function requestBack(navigate: () => void, owners: BackOwners = backOwners): boolean {
  if (owners.dispatch()) return false;
  navigate();
  return true;
}

/** useBackOwner reserves Back for `kind` while `active` is true; onBack always calls the latest callback. */
export function useBackOwner(kind: BackOwnerKind, active: boolean, onBack: () => void, owners: BackOwners = backOwners): void {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => (active ? owners.reserve(kind, () => latest.current()) : undefined), [kind, active, owners]);
}

/** Width of the screen edge where an edge Back swipe starts. */
export const EDGE_BACK_WIDTH = 24;

/** An edge Back swipe starts at the leading edge: left in left-to-right reading, right in right-to-left. */
export function startsAtBackEdge(x0: number, width: number, direction: Direction): boolean {
  return direction === 'rtl' ? x0 >= width - EDGE_BACK_WIDTH : x0 <= EDGE_BACK_WIDTH;
}

/** Horizontal travel in the Back direction (toward the trailing edge); positive for a Back swipe. */
export function backSwipeTravel(dx: number, direction: Direction): number {
  return direction === 'rtl' ? -dx : dx;
}
