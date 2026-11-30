import { act, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { AnimateInView } from './AnimateInView';

type Callback = (entries: { isIntersecting: boolean }[]) => void;
let callback: Callback = () => undefined;
const disconnect = vi.fn();

function withObserver() {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: Callback) {
        callback = cb;
      }
      observe() {}
      disconnect = disconnect;
    },
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  disconnect.mockClear();
});

test('the content waits until it is in view, is in the document all along, and is revealed once', () => {
  withObserver();
  render(<AnimateInView>Hello</AnimateInView>);
  const text = screen.getByText('Hello');
  expect(text).toHaveAttribute('data-state', 'waiting');
  act(() => callback([{ isIntersecting: false }]));
  expect(text).toHaveAttribute('data-state', 'waiting');
  act(() => callback([{ isIntersecting: true }]));
  expect(text).toHaveAttribute('data-state', 'shown');
  expect(disconnect).toHaveBeenCalled();
});

test('with once off it hides again when the content leaves the view; the element and the delay are honored', () => {
  withObserver();
  render(
    <AnimateInView once={false} as="section" delay={120} animation="fade-start">
      Lane
    </AnimateInView>,
  );
  const section = screen.getByText('Lane');
  expect(section.tagName).toBe('SECTION');
  act(() => callback([{ isIntersecting: true }]));
  expect(section).toHaveAttribute('data-state', 'shown');
  expect(section.style.animationDelay).toBe('120ms');
  act(() => callback([{ isIntersecting: false }]));
  expect(section).toHaveAttribute('data-state', 'waiting');
});

test('reduced motion or no IntersectionObserver shows the content at once', () => {
  vi.stubGlobal('IntersectionObserver', undefined);
  const { unmount } = render(<AnimateInView>Plain</AnimateInView>);
  expect(screen.getByText('Plain')).toHaveAttribute('data-state', 'shown');
  unmount();
  withObserver();
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
  render(<AnimateInView animation="scale-in">Calm</AnimateInView>);
  expect(screen.getByText('Calm')).toHaveAttribute('data-state', 'shown');
});

test('axe finds no violations', async () => {
  render(
    <AnimateInView as="section">
      <h2>Title</h2>
    </AnimateInView>,
  );
  expect(await a11yViolations()).toEqual([]);
});

test('without motion (reduced motion or no observer) the content is visible at once: no entrance and no stagger delay', () => {
  vi.stubGlobal('IntersectionObserver', undefined);
  const { unmount } = render(<AnimateInView delay={300}>Static</AnimateInView>);
  const element = screen.getByText('Static');
  expect(element).toHaveAttribute('data-state', 'shown');
  expect(element).toHaveAttribute('data-motion', 'none');
  expect(element.style.animationDelay).toBe('');
  expect(getComputedStyle(element).opacity).not.toBe('0');
  unmount();
  withObserver();
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
  render(
    <AnimateInView delay={300} animation="fade-up">
      Calm
    </AnimateInView>,
  );
  const calm = screen.getByText('Calm');
  expect(calm).toHaveAttribute('data-motion', 'none');
  expect(calm.style.animationDelay).toBe('');
});

test('with motion the entrance and the delay apply once revealed', () => {
  withObserver();
  render(<AnimateInView delay={300}>Moving</AnimateInView>);
  const element = screen.getByText('Moving');
  expect(element).toHaveAttribute('data-motion', 'entrance');
  act(() => callback([{ isIntersecting: true }]));
  expect(element.style.animationDelay).toBe('300ms');
});

test('the first render is already visible without motion: no observer, reduced motion, or no window', () => {
  vi.stubGlobal('IntersectionObserver', undefined);
  expect(renderToStaticMarkup(<AnimateInView delay={900}>First</AnimateInView>)).toContain('data-state="shown"');
  vi.unstubAllGlobals();
  withObserver();
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
  const markup = renderToStaticMarkup(<AnimateInView delay={900}>Calm</AnimateInView>);
  expect(markup).toContain('data-state="shown"');
  expect(markup).toContain('data-motion="none"');
  expect(markup).not.toContain('animation-delay');
  vi.unstubAllGlobals();
  withObserver();
  expect(renderToStaticMarkup(<AnimateInView>Moving</AnimateInView>)).toContain('data-state="waiting"');
  // A server render: no window at all, even with an observer and no reduced motion.
  vi.stubGlobal('window', undefined);
  expect(typeof window).toBe('undefined');
  const server = renderToStaticMarkup(<AnimateInView delay={900}>Server</AnimateInView>);
  vi.unstubAllGlobals();
  expect(server).toContain('data-state="shown"');
  expect(server).toContain('data-motion="none"');
});
