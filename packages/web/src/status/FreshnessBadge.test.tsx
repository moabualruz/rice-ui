import { render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { FreshnessBadge } from './FreshnessBadge';

const NOW = Date.UTC(2026, 9, 12, 14, 0, 0);
const MIN = 60_000;
const base = { now: NOW, budgetMs: 5 * MIN };

afterEach(() => vi.useRealTimers());

test('the screen reader text carries the state, the relative and the absolute time and the budget; the visible part is hidden from it', () => {
  const { container } = render(<FreshnessBadge {...base} observedAt={NOW - 2 * MIN} />);
  const text = screen.getByText('Fresh, observed 2 minutes ago, 2026-10-12 13:58:00 UTC, budget 5 minutes');
  expect(text.tagName).toBe('TIME');
  expect(text).toHaveAttribute('datetime', '2026-10-12T13:58:00.000Z');
  const visible = container.querySelector('[aria-hidden="true"]');
  expect(visible).toHaveTextContent('Fresh');
  expect(visible).toHaveTextContent('2 minutes ago');
  expect(visible).toHaveAttribute('title', 'Fresh, observed 2 minutes ago, 2026-10-12 13:58:00 UTC, budget 5 minutes');
});

test.each([
  ['stale', { observedAt: NOW - 3 * 3_600_000 }, 'Stale, observed 3 hours ago, 2026-10-12 11:00:00 UTC, budget 5 minutes', 'stale'],
  ['unknown (never observed)', { observedAt: null }, 'Unknown, never observed, budget 5 minutes', 'unknown'],
  ['partial', { observedAt: NOW - MIN, state: 'partial' as const }, 'Partial, observed 1 minute ago, 2026-10-12 13:59:00 UTC, budget 5 minutes', 'partial'],
  ['denied', { observedAt: NOW - MIN, state: 'denied' as const }, 'Unknown, observed 1 minute ago, 2026-10-12 13:59:00 UTC, budget 5 minutes', 'unknown'],
  ['unavailable', { observedAt: NOW - MIN, state: 'unavailable' as const }, 'Unknown, observed 1 minute ago, 2026-10-12 13:59:00 UTC, budget 5 minutes', 'unknown'],
])('%s is worded as text, with a tone glyph and no reliance on color', (_name, props, label, tone) => {
  const { container } = render(<FreshnessBadge {...base} {...props} />);
  expect(screen.getByText(label)).toBeInTheDocument();
  expect(container.firstElementChild).toHaveAttribute('data-freshness', tone);
  const badge = container.querySelector('[data-tone]');
  expect(badge).toHaveAttribute('data-tone', tone);
  expect(badge?.querySelector('[data-glyph]')).not.toBeNull();
});

test('fresh uses the neutral tone: freshness is not health', () => {
  const { container } = render(<FreshnessBadge {...base} observedAt={NOW} />);
  expect(container.querySelector('[data-tone]')).toHaveAttribute('data-tone', 'neutral');
});

test('without now the age is measured against the render time', () => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  render(<FreshnessBadge budgetMs={5 * MIN} observedAt={NOW - 10 * MIN} />);
  expect(screen.getByText(/^Stale, observed 10 minutes ago/)).toBeInTheDocument();
});

test('a product replaces the words', () => {
  render(<FreshnessBadge {...base} observedAt={NOW - 2 * MIN} labels={{ fresh: 'Frais', observed: (r, a) => `vu ${r}, ${a}`, ago: (d) => `il y a ${d}` }} />);
  expect(screen.getByText('Frais, vu il y a 2 minutes, 2026-10-12 13:58:00 UTC, budget 5 minutes')).toBeInTheDocument();
});

test('axe finds no violations in any state', async () => {
  render(
    <>
      <FreshnessBadge {...base} observedAt={NOW} />
      <FreshnessBadge {...base} observedAt={NOW - 3_600_000} />
      <FreshnessBadge {...base} observedAt={null} />
      <FreshnessBadge {...base} observedAt={NOW} state="partial" />
      <FreshnessBadge {...base} observedAt={NOW} state="denied" />
    </>,
  );
  expect(await a11yViolations()).toEqual([]);
});
