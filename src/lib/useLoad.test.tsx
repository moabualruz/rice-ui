import { act, renderHook } from '@testing-library/react';
import { expect, test } from 'vitest';

import { useLoad } from './useLoad';

// A deferred promise the test resolves by hand.
function later<T>() {
  let resolve!: (v: T) => void;
  const p = new Promise<T>((r) => (resolve = r));
  return { p, resolve };
}

// keep: refetches arriving faster than answers must not starve the view. The live change stream bumps a
// drawer's reload about twice a second on a busy fleet; dropping every answer that a newer request
// overtook left the drawer a skeleton forever (ticket 68, J6 and the Person node page).
test('with keep, an overtaken answer still fills an empty view, and never replaces a newer one', async () => {
  const calls = [later<string>(), later<string>(), later<string>()];
  let n = 0;
  const { result, rerender } = renderHook(({ rev }) => useLoad(() => calls[n++].p, [rev], true), { initialProps: { rev: 0 } });
  rerender({ rev: 1 });
  rerender({ rev: 2 });
  expect(n).toBe(3);
  await act(async () => calls[0].resolve('first'));
  expect(result.current.data).toBe('first');
  await act(async () => calls[2].resolve('third'));
  expect(result.current.data).toBe('third');
  await act(async () => calls[1].resolve('second'));
  expect(result.current.data).toBe('third');
});

test('without keep, only the latest answer is shown', async () => {
  const calls = [later<string>(), later<string>()];
  let n = 0;
  const { result, rerender } = renderHook(({ id }) => useLoad(() => calls[n++].p, [id]), { initialProps: { id: 'a' } });
  rerender({ id: 'b' });
  await act(async () => calls[0].resolve('for a'));
  expect(result.current.data).toBeNull();
  await act(async () => calls[1].resolve('for b'));
  expect(result.current.data).toBe('for b');
});
