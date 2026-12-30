import { renderHook, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { alwaysActive, useLive, visibilityActivity } from './useLive';

test('alwaysActive is active and its subscription is inert', () => {
  expect(alwaysActive.isActive()).toBe(true);
  expect(alwaysActive.subscribe(() => undefined)()).toBeUndefined();
});

test('visibilityActivity follows document visibility and removes its listener', () => {
  const listeners = new Set<() => void>();
  const doc = {
    visibilityState: 'visible',
    addEventListener: (_type: 'visibilitychange', listener: () => void) => void listeners.add(listener),
    removeEventListener: (_type: 'visibilitychange', listener: () => void) => void listeners.delete(listener),
  };
  const activity = visibilityActivity(doc);
  const seen = vi.fn();
  const stop = activity.subscribe(seen);
  expect(activity.isActive()).toBe(true);
  doc.visibilityState = 'hidden';
  for (const listener of listeners) listener();
  expect(seen).toHaveBeenCalledOnce();
  expect(activity.isActive()).toBe(false);
  stop();
  expect(listeners.size).toBe(0);
});

test('without a document the activity is always on; the global document is used by default', () => {
  expect(visibilityActivity(undefined)).toBeDefined();
  expect(visibilityActivity().isActive()).toBe(true);
});

test('never leaves automatic polling and retries the stream', async () => {
  const fetch = vi.fn(async () => new Response(null, { headers: { 'Content-Type': 'text/event-stream' } }));
  const { result, rerender } = renderHook((polling: 'auto' | 'never') => useLive(() => undefined, [], { url: '/events', stream: { fetch }, polling }), {
    initialProps: 'auto' as 'auto' | 'never',
  });
  await waitFor(() => expect(result.current.mode).toBe('poll'));
  rerender('never');
  expect(result.current.mode).toBe('stream');
  await waitFor(() => expect(result.current.state).toBe('failed'));
  expect(fetch).toHaveBeenCalledTimes(2);
});
