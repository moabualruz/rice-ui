import type { ApiError } from '@moabualruz/rice-ui-core/data';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { CountText, DownloadAction, EmptyState, ErrorState, PartialBanner, RedactedValue } from './states';

const error = (extra: Partial<ApiError> = {}): ApiError => ({
  class: 'unavailable-backend',
  code: 'index-offline',
  message: 'The index   did not answer.',
  correlationId: 'req-7f3a',
  ...extra,
});

test('EmptyState is a plain empty state; filtered changes the wording and offers Clear filters', async () => {
  const user = userEvent.setup();
  const clear = vi.fn();
  const { rerender } = render(<EmptyState title="No runs yet">Runs appear when a pipeline starts.</EmptyState>);
  expect(screen.getByText('No runs yet')).toBeInTheDocument();
  expect(screen.queryByRole('button')).toBeNull();
  rerender(<EmptyState title="No runs yet" filtered onClearFilters={clear} />);
  expect(screen.getByText('Nothing matches these filters')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(clear).toHaveBeenCalledTimes(1);
  rerender(<EmptyState title="x" filtered labels={{ filteredTitle: 'Keine Treffer', clearFilters: 'Zuruecksetzen' }} onClearFilters={clear} />);
  expect(screen.getByRole('button', { name: 'Zuruecksetzen' })).toBeInTheDocument();
});

test('ErrorState shows the message exactly as the API wrote it with class, code and request id, as an alert, with a retry', async () => {
  const user = userEvent.setup();
  const retry = vi.fn();
  render(<ErrorState error={error({ requiredScopes: ['work.read'], retry: { retryable: true, afterSeconds: 30 } })} onRetry={retry} />);
  const alert = screen.getByRole('alert');
  expect(alert.textContent).toContain('The index   did not answer.');
  for (const text of ['unavailable-backend', 'index-offline', 'req-7f3a', 'work.read', 'Retry in 30 seconds']) expect(alert).toHaveTextContent(text);
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(retry).toHaveBeenCalledTimes(1);
});

test('ErrorState offers no retry when the API said retrying will not help, or when there is no handler', () => {
  const { rerender } = render(<ErrorState error={error({ retry: { retryable: false } })} onRetry={() => {}} />);
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.getByText('Retrying will not help')).toBeInTheDocument();
  rerender(<ErrorState error={error()} />);
  expect(screen.queryByRole('button')).toBeNull();
});

test('PartialBanner names what is missing and why; full coverage renders nothing', () => {
  const { container, rerender } = render(<PartialBanner coverage={{ answered: 3, total: 5, missing: ['gateway', 'billing'], reason: 'Two sources timed out.' }} />);
  const banner = screen.getByRole('status');
  expect(banner).toHaveTextContent('Partial results');
  expect(banner).toHaveTextContent('Covers 3 of 5 (60%)');
  expect(banner).toHaveTextContent('Not answered: gateway, billing');
  expect(banner).toHaveTextContent('Two sources timed out.');
  rerender(<PartialBanner coverage={{ answered: 5, total: 5 }} />);
  expect(container).toBeEmptyDOMElement();
});

test('CountText shows an observed zero as 0 and an unavailable count as unknown, never as zero', () => {
  const { rerender, container } = render(<CountText count={{ state: 'observed', value: 0 }} />);
  expect(container).toHaveTextContent('0');
  expect(container.querySelector('[data-count="observed"]')).not.toBeNull();
  rerender(<CountText count={{ state: 'unavailable' }} />);
  expect(container).toHaveTextContent('Unknown');
  expect(container).not.toHaveTextContent(/^0/);
  expect(container.querySelector('[data-count="unknown"]')).not.toBeNull();
  rerender(<CountText count={{ state: 'observed', value: 12 }} unit="results" />);
  expect(container).toHaveTextContent('12 results');
  rerender(<CountText count={{ state: 'unavailable' }} labels={{ unknown: 'Unbekannt' }} />);
  expect(container).toHaveTextContent('Unbekannt');
});

test('RedactedValue carries only the word and the reason, never a value, and the bars are decorative', () => {
  const { container, rerender } = render(<RedactedValue value={{ redacted: true, reason: 'retention policy' }} />);
  expect(container).toHaveTextContent('Redacted: retention policy');
  expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
  rerender(<RedactedValue value={{ redacted: true }} labels={{ redacted: 'Geschwaerzt' }} />);
  expect(container).toHaveTextContent('Geschwaerzt');
});

test('DownloadAction is an anchor with the download attribute for a ready file and a pending button for an export on demand', async () => {
  const user = userEvent.setup();
  const download = vi.fn();
  const { rerender } = render(
    <DownloadAction href="/exports/audit.csv" filename="audit.csv" info={{ format: 'csv', bytes: 2048, rows: 1204 }}>
      Download audit export
    </DownloadAction>,
  );
  const link = screen.getByRole('link', { name: 'Download audit export' });
  expect(link).toHaveAttribute('href', '/exports/audit.csv');
  expect(link).toHaveAttribute('download', 'audit.csv');
  expect(screen.getByText('CSV, 2 KB, 1204 rows')).toBeInTheDocument();
  rerender(<DownloadAction onDownload={download}>Export</DownloadAction>);
  await user.click(screen.getByRole('button', { name: 'Export' }));
  expect(download).toHaveBeenCalledTimes(1);
  rerender(
    <DownloadAction onDownload={download} state="preparing">
      Export
    </DownloadAction>,
  );
  expect(screen.getByRole('status')).toHaveTextContent('Preparing');
  rerender(
    <DownloadAction onDownload={download} state="failed">
      Export
    </DownloadAction>,
  );
  expect(screen.getByRole('alert')).toHaveTextContent('The export failed');
});

test('axe finds no violations in the standard states', async () => {
  render(
    <div>
      <EmptyState title="No runs yet" />
      <ErrorState error={error()} onRetry={() => {}} />
      <PartialBanner coverage={{ answered: 1, total: 2, missing: ['a'] }} />
      <CountText count={{ state: 'unavailable' }} />
      <RedactedValue value={{ redacted: true }} />
      <DownloadAction href="/x.csv" info={{ format: 'csv' }}>
        Download
      </DownloadAction>
    </div>,
  );
  expect(await a11yViolations()).toEqual([]);
});
