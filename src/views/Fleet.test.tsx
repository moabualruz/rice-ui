import { render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

// uPlot draws to a real canvas jsdom does not provide; stub it so the component mounts and we assert
// data flow (promToSeries) rather than pixels.
vi.mock('uplot', () => ({
  default: class {
    destroy() {}
  },
}));

import { Fleet, promToSeries, type VMMatrix } from './Fleet';
import { MetricsNotConfigured } from '../lib/api';

const matrix: VMMatrix = {
  data: {
    result: [
      { metric: { instance: 'mkh-pc' }, values: [[1000, '1'], [1060, '2']] },
      { metric: { instance: 'hetzner' }, values: [[1000, '5'], [1060, '4']] },
    ],
  },
};

test('promToSeries aligns timestamps and maps each series to a y row with a label', () => {
  const { aligned, labels } = promToSeries(matrix);
  expect(aligned).toEqual([
    [1000, 1060],
    [1, 2],
    [5, 4],
  ]);
  expect(labels).toEqual(['mkh-pc', 'hetzner']);
});

test('promToSeries returns an empty frame for no results', () => {
  expect(promToSeries({ data: { result: [] } })).toEqual({ aligned: [[]], labels: [] });
});

test('renders the chart container once the loader resolves', async () => {
  const load = vi.fn(async () => matrix);
  render(<Fleet load={load} />);
  await waitFor(() => expect(screen.getByTestId('fleet-chart')).toBeInTheDocument());
});

test('shows an empty message when there are no metrics', async () => {
  render(<Fleet load={async () => ({ data: { result: [] } })} />);
  await waitFor(() => expect(screen.getByText('No fleet metrics.')).toBeInTheDocument());
});

test('with no metrics backend it explains how to configure one instead of erroring', async () => {
  const load = vi.fn(async () => {
    throw new MetricsNotConfigured();
  });
  render(<Fleet load={load} />);
  await waitFor(() => expect(screen.getByText(/RICE_VM_URL/)).toBeInTheDocument());
  expect(screen.queryByRole('alert')).toBeNull();
});

test('a failed metrics request shows its error (only a missing backend is explained instead)', async () => {
  render(
    <Fleet
      load={async () => {
        throw new Error('metrics request failed: 502');
      }}
    />,
  );
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('metrics request failed: 502'));
});
