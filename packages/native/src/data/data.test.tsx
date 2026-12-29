import { type ApiError, pageWindow } from '@moabualruz/rice-ui-core/data';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking, Text } from 'react-native';
import { LoadMore, Pagination } from './Pagination';
import { SearchResults } from './SearchResults';
import { CountText, DownloadAction, EmptyState, ErrorState, PartialBanner, RedactedValue, Skeleton } from './states';

const error = (extra: Partial<ApiError> = {}): ApiError => ({
  class: 'unavailable-backend',
  code: 'index-offline',
  message: 'The index   did not answer.',
  correlationId: 'req-7f3a',
  ...extra,
});

describe('states', () => {
  test('Skeleton is one status with a name; the bars are hidden from assistive technology', async () => {
    await render(<Skeleton rows={3} label="Loading rows" />);
    expect(screen.getByRole('status', { name: 'Loading rows' })).toBeOnTheScreen();
  });

  test('EmptyState is plain, filtered changes the wording and offers Clear filters', async () => {
    const clear = jest.fn();
    const { rerender } = await render(<EmptyState title="No runs yet">Runs appear when a pipeline starts.</EmptyState>);
    expect(screen.getByRole('header', { name: 'No runs yet' })).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
    await rerender(<EmptyState title="No runs yet" filtered onClearFilters={clear} />);
    expect(screen.getByText('Nothing matches these filters')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Clear filters' }));
    expect(clear).toHaveBeenCalledTimes(1);
    await rerender(<EmptyState title="x" action={<Text>custom</Text>} />);
    expect(screen.getByText('custom')).toBeOnTheScreen();
  });

  test('ErrorState shows the message exactly, class, code and request id, as an alert, with a retry unless the API said no', async () => {
    const retry = jest.fn();
    const { rerender } = await render(<ErrorState error={error({ retry: { retryable: true, afterSeconds: 30 } })} onRetry={retry} />);
    expect(screen.getByTestId('error-state').props.role).toBe('alert');
    expect(screen.getByText('The index   did not answer.')).toBeOnTheScreen();
    for (const text of ['Class: unavailable-backend', 'Code: index-offline', 'Request id: req-7f3a', 'Retry in 30 seconds']) expect(screen.getByText(text)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
    await rerender(<ErrorState error={error({ retry: { retryable: false } })} onRetry={retry} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Retrying will not help')).toBeOnTheScreen();
  });

  test('PartialBanner names what is missing and why; full coverage renders nothing', async () => {
    const { rerender } = await render(<PartialBanner coverage={{ answered: 3, total: 5, missing: ['gateway'], reason: 'One source timed out.' }} />);
    expect(screen.getByText('Partial results')).toBeOnTheScreen();
    expect(screen.getByText('Covers 3 of 5 (60%). Not answered: gateway. One source timed out.')).toBeOnTheScreen();
    await rerender(<PartialBanner coverage={{ answered: 5, total: 5 }} />);
    expect(screen.queryByText('Partial results')).toBeNull();
  });

  test('CountText shows an observed zero as 0 and an unavailable count as unknown, never as zero', async () => {
    const { rerender } = await render(<CountText count={{ state: 'observed', value: 0 }} />);
    expect(screen.getByText('0')).toBeOnTheScreen();
    await rerender(<CountText count={{ state: 'unavailable' }} />);
    expect(screen.getByLabelText('Unknown')).toBeOnTheScreen();
    expect(screen.queryByText('0')).toBeNull();
    await rerender(<CountText count={{ state: 'observed', value: 12 }} unit="results" />);
    expect(screen.getByText('12 results')).toBeOnTheScreen();
  });

  test('RedactedValue is named by the word and the reason, never by a value', async () => {
    const { rerender } = await render(<RedactedValue value={{ redacted: true, reason: 'retention policy' }} />);
    expect(screen.getByRole('text', { name: 'Redacted: retention policy' })).toBeOnTheScreen();
    await rerender(<RedactedValue value={{ redacted: true }} labels={{ redacted: 'Geschwaerzt' }} />);
    expect(screen.getByLabelText('Geschwaerzt')).toBeOnTheScreen();
  });

  test('DownloadAction opens a link or runs the export, says what the file is, and shows preparing and failed', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const download = jest.fn();
    const { rerender } = await render(
      <DownloadAction href="https://example.invalid/audit.csv" info={{ format: 'csv', bytes: 2048, rows: 1204 }}>
        Download audit export
      </DownloadAction>,
    );
    expect(screen.getByText('CSV, 2 KB, 1204 rows')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Download audit export' }));
    expect(open).toHaveBeenCalledWith('https://example.invalid/audit.csv');
    await rerender(<DownloadAction onDownload={download}>Export</DownloadAction>);
    await fireEvent.press(screen.getByRole('button', { name: 'Export' }));
    expect(download).toHaveBeenCalledTimes(1);
    await rerender(
      <DownloadAction onDownload={download} state="preparing">
        Export
      </DownloadAction>,
    );
    expect(screen.getByRole('status')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled();
    await rerender(
      <DownloadAction onDownload={download} state="failed">
        Export
      </DownloadAction>,
    );
    expect(screen.getByText('The export failed')).toBeOnTheScreen();
    await rerender(<DownloadAction>No handler</DownloadAction>);
    await fireEvent.press(screen.getByRole('button', { name: 'No handler' }));
    open.mockRestore();
  });
});

describe('Pagination and LoadMore', () => {
  test('Pagination says where the person is and disables the ends', async () => {
    const prev = jest.fn();
    const next = jest.fn();
    const first = pageWindow({ page: 1, pageSize: 50, total: { state: 'observed', value: 120 }, loaded: 50 });
    const { rerender } = await render(<Pagination window={first} onPrevious={prev} onNext={next} />);
    expect(screen.getByText('1 to 50 of 120')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Next page' }));
    expect(next).toHaveBeenCalledTimes(1);
    await rerender(<Pagination window={pageWindow({ page: 3, pageSize: 50, total: { state: 'observed', value: 120 }, loaded: 20 })} onPrevious={prev} onNext={next} />);
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Previous page' }));
    expect(prev).toHaveBeenCalledTimes(1);
  });

  test('an unknown total is worded as unknown and loading disables both buttons', async () => {
    await render(
      <Pagination
        window={pageWindow({ page: 2, pageSize: 50, total: { state: 'unavailable' }, loaded: 50 })}
        onPrevious={() => {}}
        onNext={() => {}}
        isLoading
        labels={{ previous: 'Zurueck', next: 'Weiter' }}
      />,
    );
    expect(screen.getByText('51 to 100, total: unknown')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Zurueck' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Weiter' })).toBeDisabled();
  });

  test('LoadMore loads, shows busy, offers a retry after an error and says when everything is loaded', async () => {
    const more = jest.fn();
    const { rerender } = await render(<LoadMore hasMore onLoadMore={more} summary="50 of 4213 loaded" />);
    expect(screen.getByText('50 of 4213 loaded')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Load more' }));
    expect(more).toHaveBeenCalledTimes(1);
    await rerender(<LoadMore hasMore isLoading onLoadMore={more} />);
    expect(screen.getByRole('button', { name: 'Loading' })).toBeDisabled();
    await rerender(<LoadMore hasMore error="The page could not be loaded." onLoadMore={more} />);
    expect(screen.getByText('The page could not be loaded.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(more).toHaveBeenCalledTimes(2);
    await rerender(<LoadMore hasMore={false} onLoadMore={more} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('All results loaded')).toBeOnTheScreen();
  });
});

describe('SearchResults', () => {
  const results = [
    { id: '1', title: 'Build pipeline', href: 'https://example.invalid/1', snippet: 'matched in the job name', source: 'gateway', scope: 'main' },
    { id: '2', title: 'Lint report', source: 'index' },
  ];

  test('it names the scope, the observed count, the coverage and each result with its source; a link opens', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await render(
      <SearchResults accessibilityLabel="Search results" results={results} scope="Project Alpha" total={{ state: 'observed', value: 2 }} coverage={{ answered: 5, total: 5 }} />,
    );
    expect(screen.getByText('Searched in Project Alpha')).toBeOnTheScreen();
    expect(screen.getByText('2 results')).toBeOnTheScreen();
    expect(screen.getByText('Covers 5 of 5 (100%)')).toBeOnTheScreen();
    expect(screen.queryByText('Partial results')).toBeNull();
    expect(screen.getAllByTestId('search-result')).toHaveLength(2);
    expect(screen.getByText('Source: gateway, main')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Build pipeline' }));
    expect(open).toHaveBeenCalledWith('https://example.invalid/1');
    open.mockRestore();
  });

  test('an unknown total is unknown and a partial answer shows the banner naming the missing sources', async () => {
    await render(
      <SearchResults
        accessibilityLabel="Search results"
        results={results}
        scope="all"
        total={{ state: 'unavailable' }}
        coverage={{ answered: 3, total: 5, missing: ['billing'] }}
      />,
    );
    expect(screen.getByLabelText('Unknown')).toBeOnTheScreen();
    expect(screen.queryByText('0 results')).toBeNull();
    expect(screen.getByText('Partial results')).toBeOnTheScreen();
  });

  test('no results over full coverage is a plain none; over a partial answer it says only the sources that answered', async () => {
    const { rerender } = await render(
      <SearchResults accessibilityLabel="Search results" results={[]} scope="Project Alpha" total={{ state: 'observed', value: 0 }} coverage={{ answered: 2, total: 2 }} />,
    );
    expect(screen.getByText('No results')).toBeOnTheScreen();
    await rerender(
      <SearchResults
        accessibilityLabel="Search results"
        results={[]}
        scope="Project Alpha"
        total={{ state: 'observed', value: 0 }}
        coverage={{ answered: 1, total: 2, missing: ['index'] }}
      />,
    );
    expect(screen.getByText('No results in the sources that answered')).toBeOnTheScreen();
    expect(screen.queryByText('No results')).toBeNull();
  });
});

test('a failed page offers retry even without a next cursor', async () => {
  await render(<LoadMore hasMore={false} error="Page failed" onLoadMore={() => {}} />);
  expect(screen.queryByText('All results loaded')).toBeNull();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
});
