import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { useMedia } from './useMedia';

afterEach(() => vi.unstubAllGlobals());

test('useMedia follows the media query as it changes, and stops listening on unmount', () => {
  let matches = false;
  const listeners = new Set<() => void>();
  vi.stubGlobal('matchMedia', (media: string) => ({
    get matches() {
      return matches;
    },
    media,
    addEventListener: (_: string, f: () => void) => listeners.add(f),
    removeEventListener: (_: string, f: () => void) => listeners.delete(f),
  }));
  const { result, unmount } = renderHook(() => useMedia('(min-width: 1440px)'));
  expect(result.current).toBe(false);
  matches = true;
  act(() => {
    for (const f of listeners) f();
  });
  expect(result.current).toBe(true);
  unmount();
  expect(listeners.size).toBe(0);
});
