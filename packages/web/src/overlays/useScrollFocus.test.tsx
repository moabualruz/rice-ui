import { act, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { useScrollFocus } from './useScrollFocus';

function Region() {
  const scroll = useScrollFocus<HTMLDivElement>();
  return (
    <div role="region" aria-label="List" {...scroll}>
      content
    </div>
  );
}

afterEach(() => vi.unstubAllGlobals());

const measure = (el: HTMLElement, sizes: { scrollHeight: number; clientHeight: number }) => {
  Object.defineProperty(el, 'scrollHeight', { configurable: true, value: sizes.scrollHeight });
  Object.defineProperty(el, 'clientHeight', { configurable: true, value: sizes.clientHeight });
};

test('a region that fits is not a tab stop', () => {
  render(<Region />);
  expect(screen.getByRole('region', { name: 'List' })).not.toHaveAttribute('tabindex');
});

test('a region that overflows joins the tab order, follows resizes and stops being a tab stop when it fits again', () => {
  let notify: () => void = () => {};
  const disconnect = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(cb: () => void) {
        notify = cb;
      }
      observe() {}
      disconnect = disconnect;
    },
  );
  const proto = HTMLElement.prototype;
  Object.defineProperty(proto, 'scrollHeight', { configurable: true, get: () => 400 });
  Object.defineProperty(proto, 'clientHeight', { configurable: true, get: () => 100 });
  const { unmount } = render(<Region />);
  const region = screen.getByRole('region', { name: 'List' });
  expect(region).toHaveAttribute('tabindex', '0');
  measure(region, { scrollHeight: 100, clientHeight: 100 });
  act(() => notify());
  expect(region).not.toHaveAttribute('tabindex');
  unmount();
  expect(disconnect).toHaveBeenCalled();
  // restore the prototype getters
  Reflect.deleteProperty(proto, 'scrollHeight');
  Reflect.deleteProperty(proto, 'clientHeight');
});
