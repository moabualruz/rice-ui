import { render, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { MetricTile, type MetricTileProps } from './MetricTile';

const NOW = Date.UTC(2026, 9, 12, 14, 0, 0);
const MIN = 60_000;
const fresh = { now: NOW, budgetMs: 5 * MIN, observedAt: NOW - MIN };
const tile = (props: Partial<MetricTileProps> = {}) => render(<MetricTile label="Runners online" value={7} denominator={10} freshness={fresh} {...props} />);
const group = () => screen.getByRole('group', { name: 'Runners online' });

test('a value with its denominator reads "7 of 10 (70%)" and carries the observation time', () => {
  tile();
  expect(within(group()).getByText('7 of 10 (70%)')).toBeInTheDocument();
  expect(within(group()).getByText(/^Fresh, observed 1 minute ago, 2026-10-12 13:59:00 UTC/)).toBeInTheDocument();
});

test('an observed zero is shown as zero', () => {
  tile({ value: 0, denominator: 40 });
  expect(within(group()).getByText('0 of 40 (0%)')).toBeInTheDocument();
});

test('unknown items are counted next to the value', () => {
  tile({ unknown: 2 });
  expect(within(group()).getByText('7 of 10 (70%), 2 unknown')).toBeInTheDocument();
});

test.each([
  ['a missing value', { value: null }, 'Unknown'],
  ['an unavailable source with a stale 0', { value: 0, state: 'unavailable' as const }, 'Unavailable'],
  ['a denied source', { value: 5, state: 'denied' as const }, 'Not permitted'],
  ['a set with no items', { value: 0, denominator: 0 }, 'No items'],
  ['a count whose every item is unknown', { value: 0, denominator: 4, unknown: 4 }, 'Unknown'],
])('%s is a word and never 0', (_name, props, word) => {
  tile(props);
  const g = group();
  expect(within(g).getByText(word)).toBeInTheDocument();
  expect(g.textContent).not.toMatch(/\b0\b(?! of)/);
  expect(g).toHaveAttribute('data-kind', 'word');
});

test('without a denominator the value stands alone, with its unit and any unknown count', () => {
  tile({ denominator: undefined, value: 12, unit: ' jobs', unknown: 3 });
  expect(within(group()).getByText('12 jobs')).toBeInTheDocument();
  expect(within(group()).getByText('3 unknown')).toBeInTheDocument();
});

test('the freshness state follows the source state when the tile does not set its own', () => {
  tile({ state: 'partial' });
  expect(within(group()).getByText(/^Partial, observed/)).toBeInTheDocument();
});

test('a product replaces the words', () => {
  tile({ unknown: 1, labels: { unknownCount: (c) => `${c} inconnu`, of: (n, d) => `${n} sur ${d}` } });
  expect(within(group()).getByText('7 sur 10 (70%), 1 inconnu')).toBeInTheDocument();
});

test('axe finds no violations', async () => {
  render(
    <>
      <MetricTile label="A" value={1} denominator={2} freshness={fresh} />
      <MetricTile label="B" value={null} freshness={{ ...fresh, observedAt: null }} />
      <MetricTile label="C" value={3} freshness={fresh} unknown={1} />
    </>,
  );
  expect(await a11yViolations()).toEqual([]);
});
