// The toast policy (ticket rice-ui-v1/16): headless, DOM free, no React. The web toast module wraps React Aria's queue
// and the native toast host uses the store below; both obey the same rules so a product behaves the same everywhere
// (OQ-5):
//
//   - politeness follows the tone: a danger toast is an assertive alert, every other tone a polite status;
//   - a danger toast, and any toast with an action, never dismisses itself; the person closes it;
//   - other toasts close after a timeout (6000 ms by default, never below 5000 ms), paused while the person hovers,
//     touches or focuses the region;
//   - at most `limit` toasts show at once, newest first; the rest wait.
//
// Words are the product's: a toast carries a title and an optional description, never a code or a template.

export type ToastTone = 'info' | 'success' | 'warn' | 'danger';

export type ToastContent = {
  title: string;
  description?: string;
  tone?: ToastTone;
  /** A follow-up command such as Undo or View; a toast with an action stays until it is closed. */
  action?: { label: string; onAction: () => void };
};

export type ToastOptions = {
  /** Milliseconds before the toast closes; clamped to at least 5000, ignored for danger and for an action. */
  timeout?: number;
  /** Runs when the toast closes by any route. */
  onClose?: () => void;
};

export const TOAST_DEFAULT_TIMEOUT = 6000;
export const TOAST_MIN_TIMEOUT = 5000;
export const TOAST_DEFAULT_LIMIT = 3;

/** True when the toast closes by itself. */
export const autoDismisses = (content: ToastContent): boolean => content.tone !== 'danger' && content.action === undefined;

/** True for the toasts a screen reader must hear at once. */
export const isAssertive = (content: ToastContent): boolean => content.tone === 'danger';

/** The milliseconds until the toast closes by itself, or undefined when it stays until closed. */
export function toastTimeout(content: ToastContent, requested?: number): number | undefined {
  if (!autoDismisses(content)) return undefined;
  const asked = requested !== undefined && Number.isFinite(requested) ? requested : TOAST_DEFAULT_TIMEOUT;
  return Math.max(TOAST_MIN_TIMEOUT, asked);
}

/** The text a platform announces for a toast: the title, then the description. */
export const toastAnnouncement = (content: ToastContent): string => (content.description ? `${content.title}. ${content.description}` : content.title);

export type ToastItem = { readonly key: string; readonly content: ToastContent };

export type ToastStore = {
  /** Shows a toast and returns its key. */
  show(content: ToastContent, options?: ToastOptions): string;
  close(key: string): void;
  /** Stops every running timer (the person hovers, touches or focuses the region). */
  pause(): void;
  resume(): void;
  /** The number of toasts waiting or showing. */
  readonly size: number;
  /** The showing toasts, newest first; the same array object until the list changes. */
  getSnapshot(): readonly ToastItem[];
  subscribe(listener: () => void): () => void;
};

type Timers = {
  now: () => number;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
};

type Entry = {
  item: ToastItem;
  onClose?: () => void;
  timeout: number | undefined;
  remaining: number | undefined;
  startedAt: number;
  handle: unknown;
};

export function createToastStore({ limit = TOAST_DEFAULT_LIMIT, ...timers }: { limit?: number } & Partial<Timers> = {}): ToastStore {
  const clock: Timers = {
    now: timers.now ?? (() => Date.now()),
    setTimer: timers.setTimer ?? ((fn, ms) => setTimeout(fn, ms)),
    clearTimer: timers.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>)),
  };
  const max = Math.max(1, Math.floor(limit));
  let queue: Entry[] = [];
  let snapshot: readonly ToastItem[] = [];
  let paused = false;
  let counter = 0;
  const listeners = new Set<() => void>();

  const stop = (e: Entry) => {
    if (e.handle === undefined) return;
    clock.clearTimer(e.handle);
    e.handle = undefined;
    if (e.remaining !== undefined) e.remaining = Math.max(0, e.remaining - (clock.now() - e.startedAt));
  };
  const start = (e: Entry) => {
    if (e.remaining === undefined || e.handle !== undefined) return;
    e.startedAt = clock.now();
    e.handle = clock.setTimer(() => {
      e.handle = undefined;
      close(e.item.key);
    }, e.remaining);
  };
  const sync = () => {
    const visible = queue.slice(0, max);
    for (const e of queue) {
      if (visible.includes(e) && !paused) start(e);
      else stop(e);
    }
    snapshot = visible.map((e) => e.item);
    for (const l of [...listeners]) l();
  };
  function close(key: string) {
    const found = queue.find((e) => e.item.key === key);
    if (!found) return;
    stop(found);
    queue = queue.filter((e) => e !== found);
    sync();
    found.onClose?.();
  }

  return {
    show(content, options = {}) {
      counter += 1;
      const timeout = toastTimeout(content, options.timeout);
      const entry: Entry = { item: { key: `toast-${counter}`, content }, onClose: options.onClose, timeout, remaining: timeout, startedAt: 0, handle: undefined };
      queue = [entry, ...queue];
      sync();
      return entry.item.key;
    },
    close,
    pause() {
      paused = true;
      sync();
    },
    resume() {
      paused = false;
      sync();
    },
    get size() {
      return queue.length;
    },
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
