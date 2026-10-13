import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { LogViewer } from './LogViewer';

const E = '\u001b';
const make = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}`);
const log = () => screen.getByRole('log');
const shown = () => Array.from(log().querySelectorAll('[data-line]')).map((r) => Number(r.getAttribute('data-line')));

// jsdom has no layout: the scroller reports a height of 0, so the viewer falls back to its 360 px viewport and 20 px rows.
function scrollTo(top: number) {
  const el = log();
  Object.defineProperty(el, 'scrollHeight', { configurable: true, value: 20 * 100_000 });
  Object.defineProperty(el, 'clientHeight', { configurable: true, value: 360 });
  el.scrollTop = top;
  fireEvent.scroll(el);
}

test('only the rows in view are in the DOM, however long the log is', () => {
  render(<LogViewer label="Build log" lines={make(100_000)} defaultFollow={false} />);
  const rows = shown();
  expect(rows.length).toBeLessThan(40);
  expect(rows[0]).toBe(1);
  act(() => scrollTo(20 * 50_000));
  const later = shown();
  expect(later.length).toBeLessThan(40);
  expect(later[0]).toBeGreaterThan(49_900);
  expect(log().children[1]).toBeTruthy();
});

test('the log is a named, focusable log region with aria-live off until announcements are turned on and the view follows', async () => {
  const user = userEvent.setup();
  render(<LogViewer label="Build log" lines={make(20)} />);
  expect(log()).toHaveAttribute('aria-label', 'Build log');
  expect(log()).toHaveAttribute('tabindex', '0');
  expect(log()).toHaveAttribute('aria-live', 'off');
  const toggle = screen.getByRole('button', { name: 'Announce new lines' });
  expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await user.click(toggle);
  expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(log()).toHaveAttribute('aria-live', 'polite');
  await user.click(screen.getByRole('button', { name: 'Pause' }));
  expect(log()).toHaveAttribute('aria-live', 'off');
});

test('follow and pause: following is said in words, the button toggles it, and scrolling away pauses', async () => {
  const user = userEvent.setup();
  const onFollowChange = vi.fn();
  render(<LogViewer label="Build log" lines={make(1000)} onFollowChange={onFollowChange} />);
  expect(screen.getByText('Following the end of the log')).toBeInTheDocument();
  act(() => scrollTo(100));
  expect(onFollowChange).toHaveBeenLastCalledWith(false);
  expect(screen.getByText('Paused')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Follow' }));
  expect(onFollowChange).toHaveBeenLastCalledWith(true);
  expect(screen.getByText('Following the end of the log')).toBeInTheDocument();
});

test('search finds matches by plain text, counts them and steps with the buttons and Enter', async () => {
  const user = userEvent.setup();
  const lines = ['start', `${E}[31mERROR${E}[0m one`, 'ok', 'error two', 'fine', 'Error three'];
  render(<LogViewer label="Log" lines={lines} defaultFollow={false} />);
  await user.type(screen.getByRole('searchbox', { name: 'Search the log' }), 'error');
  expect(await screen.findByText('1 of 3')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Next match' }));
  expect(screen.getByText('2 of 3')).toBeInTheDocument();
  await user.keyboard('{Enter}');
  await user.click(screen.getByRole('button', { name: 'Previous match' }));
  expect(screen.getByText(/of 3/)).toBeInTheDocument();
  expect(log().querySelectorAll('[class*="x"]').length).toBeGreaterThan(0);
  await user.clear(screen.getByRole('searchbox'));
  await user.type(screen.getByRole('searchbox'), 'zzz');
  expect(await screen.findByText('No matches')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Next match' })).toBeDisabled();
});

test('SGR colors show; every other terminal sequence is gone; the text is intact', () => {
  const lines = [`${E}[1;31mFAILED${E}[0m build`, `a${E}[2Jb${E}]0;owned\u0007c${E}[?25l`, '10%\r55%\r100%'];
  render(<LogViewer label="Log" lines={lines} defaultFollow={false} />);
  const rows = Array.from(log().querySelectorAll('[data-line]')).map((r) => r.querySelector('[translate="no"]')?.textContent);
  expect(rows).toEqual(['FAILED build', 'abc', '100%']);
  expect(log().textContent).not.toContain(E);
  expect(log().textContent).not.toContain('owned');
});

test('adversarial lines are text: markup stays text, bidi and control characters are visible markers, a giant line is cut', () => {
  const lines = ['<img src=x onerror=alert(1)>', '<script>alert(1)</script>', 'user\u202eexe.txt', 'nul\u0000', 'y'.repeat(100_000)];
  const { container } = render(<LogViewer label="Hostile" lines={lines} defaultFollow={false} maxLineChars={300} />);
  expect(container.querySelector('img, script')).toBeNull();
  const text = log().textContent ?? '';
  expect(text).toContain('<img src=x onerror=alert(1)>');
  expect(text).toContain('user<U+202E>exe.txt');
  expect(text).toContain('nul<U+0000>');
  expect(text).toContain('99700 more characters not shown');
  expect(text.includes('\u202e')).toBe(false);
});

test('line numbers are anchors; a range is marked; onAnchor gets L<n>; the Link button works from the keyboard', async () => {
  const user = userEvent.setup();
  const onAnchor = vi.fn();
  render(<LogViewer label="Log" lines={make(30)} defaultFollow={false} anchor="L5-L7" onAnchor={onAnchor} />);
  expect([5, 6, 7].map((n) => document.getElementById(`L${n}`)?.getAttribute('aria-current'))).toEqual(['location', 'location', 'location']);
  expect(document.getElementById('L8')).not.toHaveAttribute('aria-current');
  await user.click(within(document.getElementById('L9') as HTMLElement).getByRole('link'));
  expect(onAnchor).toHaveBeenLastCalledWith('L9');
  await user.click(screen.getByRole('button', { name: /Link to this line/ }));
  expect(onAnchor).toHaveBeenCalledTimes(2);
});

test('error lines are read with an error prefix and drawn in the error role', () => {
  render(<LogViewer label="Log" lines={['out', 'boom']} defaultFollow={false} isError={(i) => i === 1} />);
  expect(document.getElementById('L2')?.textContent).toContain('error: boom');
  expect(document.getElementById('L1')?.textContent).not.toContain('error:');
});

test('an empty log says so, and a product replaces the words', () => {
  render(<LogViewer label="Log" lines={[]} labels={{ empty: 'Rien pour le moment', search: 'Chercher' }} />);
  expect(screen.getByText('Rien pour le moment')).toBeInTheDocument();
  expect(screen.getByRole('searchbox', { name: 'Chercher' })).toBeInTheDocument();
});

test('the range of lines in view is stated as text', () => {
  render(<LogViewer label="Log" lines={make(1000)} defaultFollow={false} />);
  expect(screen.getByText(/^Lines 1 to \d+ of 1000$/)).toBeInTheDocument();
});

test('axe finds no violations', async () => {
  render(<LogViewer label="Build log" lines={[`${E}[31mred${E}[0m`, 'plain']} onAnchor={() => {}} defaultQuery="red" />);
  expect(await a11yViolations()).toEqual([]);
});
