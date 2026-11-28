import { render } from '@testing-library/react';
import { createElement } from 'react';
import { describe, expect, test } from 'vitest';

import { pastedLine } from './fieldText';
import { createFocusRegistry, FocusRegistryProvider, useFocusRegistry, useFocusTarget } from './focusRegistry';
import { type KeyboardEvents, type KeyboardFrame, keyboardInsetFor, revealOffset, subscribeKeyboardInset, subscribeSoftKeyboardHidden } from './keyboardInset';

describe('focus registry', () => {
  test('a request for a target that is not mounted waits for that identity', () => {
    const registry = createFocusRegistry();
    const log: string[] = [];
    expect(registry.request('row-900/note')).toBe(false);
    expect(registry.pending()).toBe('row-900/note');
    registry.register('row-1/note', { focus: () => log.push('row-1') });
    expect(log).toEqual([]);
    const unregister = registry.register('row-900/note', { focus: () => log.push('row-900') });
    expect(log).toEqual(['row-900']);
    expect(registry.pending()).toBeNull();
    unregister();
    expect(registry.isRegistered('row-900/note')).toBe(false);
    expect(registry.request('row-1/note')).toBe(true);
    expect(log).toEqual(['row-900', 'row-1']);
  });

  test('restoring to a deleted opener uses a survivor and never steals focus later', () => {
    const registry = createFocusRegistry();
    const log: string[] = [];
    registry.register('row-1/action', { focus: () => log.push('row-1') });
    const remove = registry.register('row-2/action', { focus: () => log.push('row-2') });
    registry.request('recycled-row/note');
    remove();
    expect(registry.restore('row-2/action', 'row-1/action')).toBe('row-1/action');
    expect(registry.pending()).toBeNull();
    registry.register('recycled-row/note', { focus: () => log.push('recycled-row') });
    expect(log).toEqual(['row-1']);
  });

  test('restore prefers the target, then any mounted survivor, then nothing', () => {
    const registry = createFocusRegistry();
    const log: string[] = [];
    const removeFirst = registry.register('first', { focus: () => log.push('first') });
    const removeReturn = registry.register('return', { focus: () => log.push('return') });
    expect(registry.restore('return', 'first')).toBe('return');
    removeReturn();
    expect(registry.restore('return')).toBe('first');
    removeFirst();
    expect(registry.restore('return')).toBeNull();
    expect(log).toEqual(['return', 'first']);
  });

  test('useFocusTarget registers while mounted and is inert without an id or a provider', () => {
    const registry = createFocusRegistry();
    const log: string[] = [];
    function Field({ id }: { id?: string }) {
      useFocusTarget(id, () => log.push(id ?? 'none'));
      return null;
    }
    let seen: unknown;
    function Probe() {
      seen = useFocusRegistry();
      return null;
    }
    const { rerender, unmount } = render(createElement(FocusRegistryProvider, { registry }, createElement(Field, { id: 'name' }), createElement(Probe)));
    expect(seen).toBe(registry);
    expect(registry.request('name')).toBe(true);
    rerender(createElement(FocusRegistryProvider, { registry }, createElement(Field, {})));
    expect(registry.isRegistered('name')).toBe(false);
    unmount();
    render(createElement(Field, { id: 'outside' }));
    render(createElement(FocusRegistryProvider, null, createElement(Probe)));
    expect(seen).not.toBe(registry);
    expect(log).toEqual(['name']);
  });
});

function fakeKeyboard() {
  const listeners = new Map<string, (event: { endCoordinates: KeyboardFrame }) => void>();
  const keyboard: KeyboardEvents = {
    addListener(event, listener) {
      listeners.set(event, listener);
      return { remove: () => listeners.delete(event) };
    },
  };
  const emit = (event: string, frame: KeyboardFrame = { height: 0, screenY: 0 }) => listeners.get(event)?.({ endCoordinates: frame });
  return { keyboard, listeners, emit };
}

describe('keyboard inset', () => {
  test('the Android inset follows show and hide; iOS never subscribes', () => {
    const android = fakeKeyboard();
    const insets: number[] = [];
    const stop = subscribeKeyboardInset(android.keyboard, 'android', (frame) => insets.push(keyboardInsetFor('android', frame)));
    android.emit('keyboardDidShow', { height: 789, screenY: 1517 });
    android.emit('keyboardDidHide');
    expect(insets).toEqual([789, 0]);
    stop();
    expect(android.listeners.size).toBe(0);
    const ios = fakeKeyboard();
    subscribeKeyboardInset(ios.keyboard, 'ios', () => {
      throw new Error('iOS insets natively');
    })();
    expect(ios.listeners.size).toBe(0);
    expect(keyboardInsetFor('ios', { height: 300, screenY: 500 })).toBe(0);
  });

  test('a field under the keyboard scrolls above it with room for its message', () => {
    expect(revealOffset({ fieldTop: 1600, fieldBottom: 1660, viewportTop: 100, keyboardTop: 1517, scrollOffset: 400, margin: 72 })).toBe(615);
    expect(revealOffset({ fieldTop: 300, fieldBottom: 360, viewportTop: 100, keyboardTop: 1517, scrollOffset: 0, margin: 72 })).toBeNull();
    expect(revealOffset({ fieldTop: 150, fieldBottom: 1600, viewportTop: 100, keyboardTop: 1000, scrollOffset: 20, margin: 72 })).toBe(70);
    expect(revealOffset({ fieldTop: 100, fieldBottom: 1600, viewportTop: 100, keyboardTop: 1000, scrollOffset: 20, margin: 72 })).toBeNull();
  });

  test('iOS ends editing when a software keyboard collapses to its bar; a hardware keyboard keeps focus', () => {
    const ios = fakeKeyboard();
    let ended = 0;
    const stop = subscribeSoftKeyboardHidden(
      ios.keyboard,
      'ios',
      () => 1376,
      () => {
        ended += 1;
      },
    );
    ios.emit('keyboardDidShow', { height: 66, screenY: 1310 });
    expect(ended).toBe(0);
    ios.emit('keyboardDidShow', { height: 403, screenY: 973 });
    ios.emit('keyboardDidShow', { height: 68.5, screenY: 1307.5 });
    ios.emit('keyboardDidChangeFrame', { height: 66, screenY: 1206 });
    expect(ended).toBe(1);
    ios.emit('keyboardDidShow', { height: 403, screenY: 973 });
    ios.emit('keyboardDidHide', { height: 85, screenY: 1376 });
    expect(ended).toBe(1);
    stop();
    expect(ios.listeners.size).toBe(0);
    const android = fakeKeyboard();
    subscribeSoftKeyboardHidden(
      android.keyboard,
      'android',
      () => 2400,
      () => {
        throw new Error('Android keeps its own behavior');
      },
    )();
    expect(android.listeners.size).toBe(0);
  });
});

test('pasted line breaks become spaces as they arrive', () => {
  expect(pastedLine('RJ\r\n612 x')).toBe('RJ 612 x');
  expect(pastedLine('  keep  spaces ')).toBe('  keep  spaces ');
});
