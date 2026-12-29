import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { autoDismisses, createToastQueue, TOAST_DEFAULT_TIMEOUT, TOAST_MIN_TIMEOUT, ToastRegion } from './toast';

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => vi.useRealTimers());

const setup = (limit?: number) => {
  const queue = createToastQueue({ limit });
  render(<ToastRegion queue={queue} />);
  return queue;
};
const show = (queue: ReturnType<typeof createToastQueue>, ...args: Parameters<typeof queue.show>) => {
  let key = '';
  act(() => {
    key = queue.show(...args);
  });
  return key;
};
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

test('the region is the Notifications landmark; a status toast is polite, a danger toast is an assertive alert', () => {
  const queue = setup();
  expect(screen.queryByRole('region')).toBeNull();
  show(queue, { title: 'Export ready', description: 'audit.csv', tone: 'success' });
  show(queue, { title: 'Export failed', tone: 'danger' });
  const status = screen.getByRole('status');
  expect(status).toHaveTextContent('Export ready');
  expect(status).toHaveTextContent('audit.csv');
  expect(status).toHaveAttribute('aria-live', 'polite');
  const alert = screen.getByRole('alert');
  expect(alert).toHaveTextContent('Export failed');
  expect(alert).toHaveAttribute('aria-live', 'assertive');
  expect(screen.getAllByRole('alertdialog')).toHaveLength(2);
  expect(screen.getByRole('region', { name: 'Notifications' })).toBeInTheDocument();
});

test('an info toast closes after the default timeout and a requested shorter timeout is raised to the minimum', () => {
  const queue = setup();
  show(queue, { title: 'Saved' });
  advance(TOAST_DEFAULT_TIMEOUT - 100);
  expect(screen.getByText('Saved')).toBeInTheDocument();
  advance(200);
  expect(screen.queryByText('Saved')).toBeNull();
  expect(queue.size).toBe(0);

  show(queue, { title: 'Quick' }, { timeout: 1000 });
  advance(TOAST_MIN_TIMEOUT - 100);
  expect(screen.getByText('Quick')).toBeInTheDocument();
  advance(200);
  expect(screen.queryByText('Quick')).toBeNull();
});

test('a danger toast and a toast with an action never close by themselves; the close button does and onClose runs', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const queue = setup();
  const onClose = vi.fn();
  const undo = vi.fn();
  expect(autoDismisses({ title: 'x', tone: 'danger' })).toBe(false);
  expect(autoDismisses({ title: 'x', action: { label: 'Undo', onAction: undo } })).toBe(false);
  expect(autoDismisses({ title: 'x', tone: 'warn' })).toBe(true);
  show(queue, { title: 'Disk full', tone: 'danger' }, { timeout: 1000, onClose });
  show(queue, { title: 'Item removed', action: { label: 'Undo', onAction: undo } });
  advance(10 * 60 * 1000);
  expect(screen.getByText('Disk full')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Undo' }));
  expect(undo).toHaveBeenCalledTimes(1);
  const failed = screen.getByRole('alertdialog', { name: /Disk full/ });
  await user.click(within(failed).getByRole('button', { name: 'Dismiss' }));
  expect(screen.queryByText('Disk full')).toBeNull();
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('hovering the region pauses the timers and leaving resumes them', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const queue = setup();
  show(queue, { title: 'Synced' });
  await user.hover(screen.getByRole('region', { name: 'Notifications' }));
  advance(TOAST_DEFAULT_TIMEOUT * 3);
  expect(screen.getByText('Synced')).toBeInTheDocument();
  await user.unhover(screen.getByRole('region', { name: 'Notifications' }));
  advance(TOAST_DEFAULT_TIMEOUT + 100);
  expect(screen.queryByText('Synced')).toBeNull();
});

test('keyboard focus inside a toast pauses its timer', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const queue = setup();
  show(queue, { title: 'Indexed' });
  await user.tab();
  expect(screen.getByRole('alertdialog')).toHaveFocus();
  advance(TOAST_DEFAULT_TIMEOUT * 3);
  expect(screen.getByText('Indexed')).toBeInTheDocument();
});

test('at most `limit` toasts show; closing one brings the next from the queue', () => {
  const queue = setup(2);
  const keys = [1, 2, 3, 4].map((n) => show(queue, { title: `Toast ${n}`, tone: 'danger' }));
  expect(screen.getAllByRole('alertdialog')).toHaveLength(2);
  expect(queue.size).toBe(4);
  // The newest toasts show first; closing a showing toast brings the next waiting one in.
  expect(screen.getByText('Toast 4')).toBeInTheDocument();
  expect(screen.queryByText('Toast 2')).toBeNull();
  act(() => queue.close(keys[3]));
  expect(screen.getAllByRole('alertdialog')).toHaveLength(2);
  expect(screen.getByText('Toast 2')).toBeInTheDocument();
  expect(queue.size).toBe(3);
});

test('the wording is replaceable and a foreign queue is refused', () => {
  const queue = createToastQueue();
  render(<ToastRegion queue={queue} labels={{ region: 'Benachrichtigungen', close: 'Schliessen' }} />);
  show(queue, { title: 'Fertig' });
  expect(screen.getByRole('region', { name: 'Benachrichtigungen' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Schliessen' })).toBeInTheDocument();
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  expect(() => render(<ToastRegion queue={{ show: () => '', close: () => {}, size: 0 }} />)).toThrow(/createToastQueue/);
  spy.mockRestore();
});

test('axe finds no violations with a status, an alert and an action toast showing', async () => {
  const queue = setup();
  show(queue, { title: 'Export ready', tone: 'success' });
  show(queue, { title: 'Export failed', description: 'The disk is full', tone: 'danger' });
  show(queue, { title: 'Item removed', action: { label: 'Undo', onAction: () => {} } });
  expect(await a11yViolations()).toEqual([]);
});

test('overflowing notifications scroll by keyboard and show the newest message first', async () => {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const height = vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(800);
  try {
    const queue = setup();
    show(queue, { title: 'Earlier', description: 'Details '.repeat(100), tone: 'danger' });
    await user.tab();
    const list = screen.getByRole('list');
    expect(list).toHaveFocus();
    list.scrollTop = 300;
    show(queue, { title: 'Newest', tone: 'danger' });
    expect(list.scrollTop).toBe(0);
    await user.tab();
    const newest = screen.getByRole('alertdialog', { name: 'Newest' });
    expect(newest).toHaveFocus();
    await user.tab();
    expect(within(newest).getByRole('button', { name: 'Dismiss' })).toHaveFocus();
  } finally {
    height.mockRestore();
  }
});
