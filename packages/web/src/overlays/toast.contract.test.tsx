import * as rac from 'react-aria-components';
import { expect, test } from 'vitest';
import racPkg from '../../../../node_modules/react-aria-components/package.json' with { type: 'json' };
import pkg from '../../package.json' with { type: 'json' };

// The contract of ./toast.tsx with React Aria Components. The toast exports are UNSTABLE_ in 1.23.0; this test fails
// when the package version moves off the pin or an export the module needs disappears or changes shape, so the
// break shows up here, in one place, before any product sees it.
const PINNED = '1.23.0';

test('react-aria-components is pinned exactly and the installed copy is the pinned version', () => {
  expect(pkg.dependencies['react-aria-components']).toBe(PINNED);
  expect(racPkg.version).toBe(PINNED);
});

test('the unstable toast exports used by toast.tsx exist', () => {
  for (const name of ['UNSTABLE_ToastRegion', 'UNSTABLE_ToastList', 'UNSTABLE_Toast', 'UNSTABLE_ToastContent', 'UNSTABLE_ToastQueue', 'UNSTABLE_ToastStateContext']) {
    expect((rac as Record<string, unknown>)[name], name).toBeTruthy();
  }
});

test('the toast queue keeps the add and close signatures and the visible limit', () => {
  const queue = new rac.UNSTABLE_ToastQueue<{ title: string }>({ maxVisibleToasts: 1 });
  const closed: string[] = [];
  const a = queue.add({ title: 'a' }, { onClose: () => closed.push('a') });
  const b = queue.add({ title: 'b' });
  expect(typeof a).toBe('string');
  expect(queue.visibleToasts.map((t) => t.content.title)).toEqual(['b']);
  // The newest toast comes first, so the visible limit keeps the most recent ones.
  queue.close(b);
  expect(queue.visibleToasts.map((t) => t.key)).toEqual([a]);
  queue.close(a);
  expect(closed).toEqual(['a']);
  expect(queue.visibleToasts).toEqual([]);
  expect(typeof queue.pauseAll).toBe('function');
  expect(typeof queue.resumeAll).toBe('function');
});
