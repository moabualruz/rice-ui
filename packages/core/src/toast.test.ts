import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import {
  autoDismisses,
  createToastStore,
  isAssertive,
  TOAST_DEFAULT_LIMIT,
  TOAST_DEFAULT_TIMEOUT,
  TOAST_MIN_TIMEOUT,
  type ToastContent,
  toastAnnouncement,
  toastTimeout,
} from './toast';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('policy', () => {
  const cases: [string, ToastContent, boolean, boolean][] = [
    ['info', { title: 'a' }, true, false],
    ['success', { title: 'a', tone: 'success' }, true, false],
    ['warn', { title: 'a', tone: 'warn' }, true, false],
    ['danger', { title: 'a', tone: 'danger' }, false, true],
    ['with an action', { title: 'a', action: { label: 'Undo', onAction: () => {} } }, false, false],
    ['danger with an action', { title: 'a', tone: 'danger', action: { label: 'Retry', onAction: () => {} } }, false, true],
  ];
  test.each(cases)('%s: autoDismisses %s, assertive %s', (_name, content, auto, assertive) => {
    expect(autoDismisses(content)).toBe(auto);
    expect(isAssertive(content)).toBe(assertive);
  });

  test.each([
    [undefined, TOAST_DEFAULT_TIMEOUT],
    [1000, TOAST_MIN_TIMEOUT],
    [5000, 5000],
    [12000, 12000],
    [Number.NaN, TOAST_DEFAULT_TIMEOUT],
    [Number.POSITIVE_INFINITY, TOAST_DEFAULT_TIMEOUT],
  ])('timeout %s becomes %s for a status toast', (requested, expected) => {
    expect(toastTimeout({ title: 'a' }, requested)).toBe(expected);
  });

  test('a danger toast or an action toast has no timeout whatever is asked', () => {
    expect(toastTimeout({ title: 'a', tone: 'danger' }, 1000)).toBeUndefined();
    expect(toastTimeout({ title: 'a', action: { label: 'x', onAction: () => {} } }, 1000)).toBeUndefined();
  });

  test('the announcement is the title, then the description', () => {
    expect(toastAnnouncement({ title: 'Saved' })).toBe('Saved');
    expect(toastAnnouncement({ title: 'Saved', description: 'audit.csv' })).toBe('Saved. audit.csv');
  });
});

describe('store', () => {
  test('shows newest first, limited, and promotes a waiting toast when a showing one closes', () => {
    const store = createToastStore({ limit: 2 });
    const keys = ['a', 'b', 'c'].map((title) => store.show({ title, tone: 'danger' }));
    expect(store.getSnapshot().map((t) => t.content.title)).toEqual(['c', 'b']);
    expect(store.size).toBe(3);
    store.close(keys[2]);
    expect(store.getSnapshot().map((t) => t.content.title)).toEqual(['b', 'a']);
    expect(store.size).toBe(2);
    expect(TOAST_DEFAULT_LIMIT).toBe(3);
  });

  test('the snapshot is the same array until the list changes, and listeners hear each change', () => {
    const store = createToastStore();
    const listener = vi.fn();
    const off = store.subscribe(listener);
    const first = store.getSnapshot();
    expect(store.getSnapshot()).toBe(first);
    const key = store.show({ title: 'a' });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot()).not.toBe(first);
    store.close(key);
    expect(listener).toHaveBeenCalledTimes(2);
    off();
    store.show({ title: 'b' });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  test('a status toast closes after its timeout and runs onClose once; closing twice is harmless', () => {
    const store = createToastStore();
    const onClose = vi.fn();
    const key = store.show({ title: 'a' }, { onClose });
    vi.advanceTimersByTime(TOAST_DEFAULT_TIMEOUT - 1);
    expect(store.size).toBe(1);
    vi.advanceTimersByTime(1);
    expect(store.size).toBe(0);
    expect(onClose).toHaveBeenCalledTimes(1);
    store.close(key);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('a danger toast and an action toast stay; the timer of a waiting toast starts only when it shows', () => {
    const store = createToastStore({ limit: 1 });
    store.show({ title: 'old' });
    store.show({ title: 'stays', tone: 'danger' });
    vi.advanceTimersByTime(60_000);
    expect(store.getSnapshot().map((t) => t.content.title)).toEqual(['stays']);
    expect(store.size).toBe(2);
    store.close(store.getSnapshot()[0].key);
    expect(store.getSnapshot().map((t) => t.content.title)).toEqual(['old']);
    vi.advanceTimersByTime(TOAST_DEFAULT_TIMEOUT - 1);
    expect(store.size).toBe(1);
    vi.advanceTimersByTime(1);
    expect(store.size).toBe(0);
  });

  test('pause stops the timers and keeps the remaining time; resume continues; a toast shown while paused waits', () => {
    const store = createToastStore();
    store.show({ title: 'a' });
    vi.advanceTimersByTime(4000);
    store.pause();
    vi.advanceTimersByTime(60_000);
    expect(store.size).toBe(1);
    store.show({ title: 'b' });
    vi.advanceTimersByTime(60_000);
    expect(store.size).toBe(2);
    store.resume();
    vi.advanceTimersByTime(1999);
    expect(store.size).toBe(2);
    vi.advanceTimersByTime(1);
    expect(store.getSnapshot().map((t) => t.content.title)).toEqual(['b']);
    vi.advanceTimersByTime(3999);
    expect(store.size).toBe(1);
    vi.advanceTimersByTime(1);
    expect(store.size).toBe(0);
  });

  test('a limit below one is raised to one, and an injected clock drives the timers', () => {
    const fired: (() => void)[] = [];
    const store = createToastStore({ limit: 0, setTimer: (fn) => fired.push(fn), clearTimer: () => {}, now: () => 0 });
    store.show({ title: 'a' });
    store.show({ title: 'b' });
    expect(store.getSnapshot()).toHaveLength(1);
    fired[fired.length - 1]();
    expect(store.size).toBe(1);
  });
});
