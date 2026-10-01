import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { ago, ageDays } from '../lib/status';
import { useTimeLabelClock } from './useMetricFreshnessClock';

function Age({ sample }: { sample: string }) {
  const now = useTimeLabelClock([sample]);
  return <time>{ago(sample, now)}</time>;
}

function Countdown({ deadline }: { deadline: string }) {
  const now = useTimeLabelClock([], undefined, [deadline]);
  const seconds = Math.max(0, Math.round((Date.parse(deadline) - now) / 1000));
  return <time>{seconds < 60 ? `${seconds}s` : `${Math.ceil(seconds / 60)}m`}</time>;
}

function DayAge({ sample }: { sample: string }) {
  const now = useTimeLabelClock([sample]);
  return <time>{ageDays(sample, now)}</time>;
}

function Expiry({ deadline, nowOverride }: { deadline: number; nowOverride?: number }) {
  const now = useTimeLabelClock([], nowOverride, [], [], [deadline]);
  return <time>{now > deadline ? 'expired' : 'fresh'}</time>;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('relative ages update at their next display boundary without another event', () => {
  const sample = '2026-09-27T12:00:00.000Z';
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(sample) + 59_000);
  render(<Age sample={sample} />);

  expect(screen.getByText('59s ago')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(501));
  expect(screen.getByText('1m ago')).toBeInTheDocument();
});

test('relative ages keep advancing after successive timer wakes', () => {
  const sample = '2026-09-27T12:00:00.000Z';
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(sample));
  render(<Age sample={sample} />);
  act(() => vi.advanceTimersByTime(501));
  expect(screen.getByText('1s ago')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByText('2s ago')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByText('3s ago')).toBeInTheDocument();
});

test('reset countdowns update at their next displayed second without polling', () => {
  const deadline = '2026-09-27T12:00:00.000Z';
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(deadline) - 1_700);
  render(<Countdown deadline={deadline} />);

  expect(screen.getByText('2s')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(201));
  expect(screen.getByText('1s')).toBeInTheDocument();
});

test('reset countdowns update when they cross from minutes to seconds', () => {
  const deadline = '2026-09-27T12:00:00.000Z';
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(deadline) - 61_000);
  render(<Countdown deadline={deadline} />);

  expect(screen.getByText('2m')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(501));
  expect(screen.getByText('1m')).toBeInTheDocument();
});

test('countdowns keep advancing to zero after successive wakes', () => {
  const deadline = '2026-09-27T12:00:00.000Z';
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(deadline) - 1700);
  render(<Countdown deadline={deadline} />);
  act(() => vi.advanceTimersByTime(201));
  expect(screen.getByText('1s')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByText('0s')).toBeInTheDocument();
  expect(vi.getTimerCount()).toBe(0);
});

test('an explicit expiry wakes strictly after its deadline without age labels', () => {
  vi.useFakeTimers();
  vi.setSystemTime(1000);
  render(<Expiry deadline={2000} />);
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByText('fresh')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByText('expired')).toBeInTheDocument();
  expect(vi.getTimerCount()).toBe(0);
});

test('expiry replacement, explicit clock overrides and unmount cancel old timers', () => {
  vi.useFakeTimers();
  vi.setSystemTime(1000);
  const { rerender, unmount } = render(<Expiry deadline={2000} />);
  expect(vi.getTimerCount()).toBe(1);
  rerender(<Expiry deadline={4000} />);
  expect(vi.getTimerCount()).toBe(1);
  act(() => vi.advanceTimersByTime(1001));
  expect(screen.getByText('fresh')).toBeInTheDocument();
  rerender(<Expiry deadline={4000} nowOverride={1000} />);
  expect(vi.getTimerCount()).toBe(0);
  rerender(<Expiry deadline={4000} />);
  expect(vi.getTimerCount()).toBe(1);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

test('whole-day ages update at midnight from the sample timestamp without another event', () => {
  const sample = '2026-09-27T12:00:00.000Z';
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(sample) + 86_400_000 - 1);
  render(<DayAge sample={sample} />);

  expect(screen.getByText('0d')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(2));
  expect(screen.getByText('1d')).toBeInTheDocument();
});
