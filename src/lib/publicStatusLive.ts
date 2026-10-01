import { getPublicStatus, type PublicStatus } from './api';

const frameBytes = 64 * 1024;

function publicSnapshot(data: string): PublicStatus | null {
  if (new TextEncoder().encode(data).byteLength > frameBytes) return null;
  try {
    const value: unknown = JSON.parse(data);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const snapshot = value as Record<string, unknown>;
    if (Object.keys(snapshot).some((key) => key !== 'services' && key !== 'incidents')) return null;
    const items = (value: unknown): value is PublicStatus['services'] => Array.isArray(value) && value.every((item: unknown) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
      const row = item as Record<string, unknown>;
      return Object.keys(row).every((key) => key === 'title' || key === 'status')
        && typeof row.status === 'string' && (row.title === undefined || typeof row.title === 'string');
    });
    if (!items(snapshot.services) || !items(snapshot.incidents)) return null;
    return { services: snapshot.services, incidents: snapshot.incidents };
  } catch {
    return null;
  }
}

function retryable(error: unknown): boolean {
  const status = /request failed: (\d+)/.exec(error instanceof Error ? error.message : '');
  return !status || Number(status[1]) === 408 || Number(status[1]) === 429 || Number(status[1]) >= 500;
}

// Only the anonymous projection enters this subscription. A successful push or recovery cancels
// failed-read retries; a delayed GET can never replace a newer pushed snapshot.
export function subscribePublicStatus(onStatus: (status: PublicStatus) => void, onUnavailable: (failed: boolean) => void): () => void {
  let active = true;
  let generation = 0;
  let controller: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let delay = 1000;
  let recovering = false;
  let terminal = false;
  let es: EventSource | undefined;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  let reconnectDelay = 1000;

  const cancelRefresh = () => {
    generation++;
    controller?.abort();
    controller = undefined;
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    delay = 1000;
  };
  const refresh = async () => {
    const turn = ++generation;
    controller = new AbortController();
    try {
      const status = await getPublicStatus(controller.signal);
      if (!active || turn !== generation) return;
      controller = undefined;
      delay = 1000;
      terminal = false;
      onStatus(status);
      onUnavailable(false);
    } catch (error) {
      if (!active || turn !== generation) return;
      controller = undefined;
      onUnavailable(true);
      if (retryable(error)) {
        timer = setTimeout(() => {
          timer = undefined;
          void refresh();
        }, delay);
        delay = Math.min(delay * 2, 30_000);
      } else {
        terminal = true;
        if (reconnectTimer !== undefined) clearTimeout(reconnectTimer);
        reconnectTimer = undefined;
        es?.close();
      }
    }
  };
  const recover = () => {
    if (active && !terminal && controller === undefined && timer === undefined) void refresh();
  };
  const reconcile = () => {
    if (!active) return;
    cancelRefresh();
    terminal = false;
    recovering = true;
    void refresh();
  };

  const connect = () => {
    if (!active || terminal || typeof EventSource === 'undefined') return;
    const stream = new EventSource('/api/status/public/watch');
    es = stream;
    stream.addEventListener('status', (event) => {
      const status = publicSnapshot((event as MessageEvent<string>).data);
      if (!active || es !== stream) return;
      if (!status) {
        reconcile();
        return;
      }
      cancelRefresh();
      terminal = false;
      recovering = false;
      reconnectDelay = 1000;
      onStatus(status);
      onUnavailable(false);
    });
    stream.addEventListener('invalidate', () => {
      if (es !== stream) return;
      reconnectDelay = 1000;
      reconcile();
    });
    stream.onmessage = () => { if (es === stream) reconcile(); }; // never ingest private events
    stream.onerror = () => {
      if (!active || terminal || es !== stream) return;
      if (!recovering) reconcile();
      else recover();
      // Chrome permanently closes EventSource on some HTTP errors (including a temporary 503).
      // CONNECTING remains browser-owned; only CLOSED needs an explicit bounded reconnect.
      if (stream.readyState === 2 && reconnectTimer === undefined) {
        stream.close();
        reconnectTimer = setTimeout(() => {
          reconnectTimer = undefined;
          connect();
        }, reconnectDelay);
        reconnectDelay = Math.min(reconnectDelay * 2, 30_000);
      }
    };
  };
  void refresh();
  connect();
  return () => {
    active = false;
    cancelRefresh();
    if (reconnectTimer !== undefined) clearTimeout(reconnectTimer);
    es?.close();
  };
}
