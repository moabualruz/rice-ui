import type { WatchMessage } from './api';

const listeners = new Set<(event: WatchMessage) => void>();
const connectionListeners = new Set<(connected: boolean) => void>();
let connected = false;
const machineHealthFields = new Set(['cpu', 'mem', 'disk', 'io', 'up']);

export function isMachineHealthPath(path: string) {
  const [container, field, extra] = path.split('.');
  return extra === undefined && (container === 'health' || container === 'healthObservedAt') && machineHealthFields.has(field);
}

function isBoundedMachineHealthChange(path: string, change: { old: unknown; new: unknown }) {
  if (!isMachineHealthPath(path)) return false;
  const timestamp = path.startsWith('healthObservedAt.');
  const valid = (value: unknown) =>
    value === null || value === undefined ||
    (timestamp ? typeof value === 'string' && value.length <= 64 : typeof value === 'number' && Number.isFinite(value));
  return valid(change.old) && valid(change.new);
}

export function canSkipEventReload(event: WatchMessage, ui: { view: string; drawerOpen: boolean; paletteOpen: boolean; selectedId?: string; selectedKind?: string }) {
  if (event.kind === 'stats_snapshot') return true;
  const noOverlay = !ui.drawerOpen && !ui.paletteOpen;
  // Titles are omitted from event payloads, so this event invalidates affected projections.
  if (event.kind === 'title_update') return false;
  if (event.kind !== 'machine_health' || !noOverlay) return false;

  const changes = event.changes;
  if (!changes || Object.keys(changes).length === 0) return false;
  const machines = Object.entries(changes);
  if (machines.length > 16) return false;
  if (ui.selectedKind === 'Machine' && ui.selectedId && Object.hasOwn(changes, ui.selectedId)) return false;

  let hasHealthChange = false;
  for (const [id, fields] of machines) {
    if (id.length > 512) return false;
    const entries = Object.entries(fields);
    if (entries.length === 0 || entries.length > 10 || entries.some(([path, change]) => !isBoundedMachineHealthChange(path, change))) return false;
    hasHealthChange = true;
  }
  return hasHealthChange;
}

export function isConfigSourcesEvent(event: WatchMessage) {
  return event.kind === 'source_config' || event.kind === 'source_status' || event.kind === 'forge_rates' || event.kind === 'forge_hits';
}

export function publishLiveMessage(event: WatchMessage) {
  for (const listener of listeners) listener(event);
}

export function setLiveConnected(next: boolean) {
  if (connected === next) return;
  connected = next;
  for (const listener of connectionListeners) listener(next);
}

export function isLiveConnected() {
  return connected;
}

export function subscribeLiveConnection(listener: (connected: boolean) => void) {
  connectionListeners.add(listener);
  return () => {
    connectionListeners.delete(listener);
  };
}

export function subscribeLiveMessages(listener: (event: WatchMessage) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
