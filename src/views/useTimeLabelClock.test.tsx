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

test('whole-day ages update at midnight from the sample timestamp without another event', () => {
  const sample = '2026-09-27T12:00:00.000Z';
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(sample) + 86_400_000 - 1);
  render(<DayAge sample={sample} />);

  expect(screen.getByText('0d')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(2));
  expect(screen.getByText('1d')).toBeInTheDocument();
});
