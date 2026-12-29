import { pageWindow } from '@moabualruz/rice-ui-core/data';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { LoadMore, Pagination } from './Pagination';

test('Pagination says where the person is, disables Previous on the first page and Next on the last, and calls back', async () => {
  const user = userEvent.setup();
  const onPrevious = vi.fn();
  const onNext = vi.fn();
  const first = pageWindow({ page: 1, pageSize: 50, total: { state: 'observed', value: 120 }, loaded: 50 });
  const { rerender } = render(<Pagination window={first} onPrevious={onPrevious} onNext={onNext} />);
  expect(screen.getByRole('navigation', { name: 'Pagination' })).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('1 to 50 of 120');
  expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'Next page' }));
  expect(onNext).toHaveBeenCalledTimes(1);
  const last = pageWindow({ page: 3, pageSize: 50, total: { state: 'observed', value: 120 }, loaded: 20 });
  rerender(<Pagination window={last} onPrevious={onPrevious} onNext={onNext} />);
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'Previous page' }));
  expect(onPrevious).toHaveBeenCalledTimes(1);
});

test('an unknown total is worded as unknown, loading disables both buttons, and the wording is replaceable', () => {
  const page = pageWindow({ page: 2, pageSize: 50, total: { state: 'unavailable' }, loaded: 50 });
  render(<Pagination window={page} onPrevious={() => {}} onNext={() => {}} isLoading labels={{ name: 'Seiten', previous: 'Zurueck', next: 'Weiter' }} />);
  expect(screen.getByRole('status')).toHaveTextContent('51 to 100, total: unknown');
  expect(screen.getByRole('navigation', { name: 'Seiten' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Zurueck' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Weiter' })).toBeDisabled();
});

test('LoadMore loads, shows pending, offers a retry after an error and says when everything is loaded', async () => {
  const user = userEvent.setup();
  const onLoadMore = vi.fn();
  const { rerender } = render(<LoadMore hasMore onLoadMore={onLoadMore} summary="50 of 4213 loaded" />);
  expect(screen.getByText('50 of 4213 loaded')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Load more' }));
  expect(onLoadMore).toHaveBeenCalledTimes(1);
  rerender(<LoadMore hasMore isLoading onLoadMore={onLoadMore} />);
  expect(screen.getByRole('button', { name: 'Loading' })).toHaveAttribute('aria-disabled', 'true');
  rerender(<LoadMore hasMore error="The page could not be loaded." onLoadMore={onLoadMore} />);
  expect(screen.getByRole('alert')).toHaveTextContent('The page could not be loaded.');
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(onLoadMore).toHaveBeenCalledTimes(2);
  rerender(<LoadMore hasMore={false} onLoadMore={onLoadMore} />);
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.getByRole('status')).toHaveTextContent('All results loaded');
});

test('LoadMore only announces completion after a successful load', () => {
  render(<LoadMore hasMore={false} hasLoadedSuccessfully={false} onLoadMore={() => {}} />);
  expect(screen.queryByText('All results loaded')).toBeNull();
});

test('LoadMore distinguishes first-page loading and errors from completion', async () => {
  const user = userEvent.setup();
  const onRetryInitial = vi.fn();
  const { rerender } = render(<LoadMore hasMore={false} isInitialLoading onLoadMore={() => {}} onRetryInitial={onRetryInitial} />);
  expect(screen.getByRole('status')).toHaveTextContent('Loading');
  expect(screen.queryByText('All results loaded')).toBeNull();

  rerender(<LoadMore hasMore={false} initialError="The first page could not be loaded." onLoadMore={() => {}} onRetryInitial={onRetryInitial} />);
  expect(screen.getByRole('alert')).toHaveTextContent('The first page could not be loaded.');
  expect(screen.queryByText('All results loaded')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(onRetryInitial).toHaveBeenCalledTimes(1);
});

test('axe finds no violations in either', async () => {
  render(
    <div>
      <Pagination window={pageWindow({ page: 1, pageSize: 10, total: { state: 'observed', value: 30 }, loaded: 10 })} onPrevious={() => {}} onNext={() => {}} />
      <LoadMore hasMore onLoadMore={() => {}} />
    </div>,
  );
  expect(await a11yViolations()).toEqual([]);
});

test('a failed page offers retry even without a next cursor', () => {
  render(<LoadMore hasMore={false} error="Page failed" onLoadMore={() => {}} />);
  expect(screen.queryByText('All results loaded')).toBeNull();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
});

test('the final page focuses completion only when its disappearing button held focus', async () => {
  const user = userEvent.setup();
  const page = (hasMore: boolean, isLoading = false) => (
    <>
      <button type="button">Elsewhere</button>
      <LoadMore hasMore={hasMore} isLoading={isLoading} onLoadMore={() => {}} />
    </>
  );
  const { rerender } = render(page(true));
  screen.getByRole('button', { name: 'Load more' }).focus();
  await user.keyboard('{Enter}');
  rerender(page(true, true));
  rerender(page(false));
  expect(screen.getByRole('status')).toHaveFocus();
  rerender(page(true));
  await user.click(screen.getByRole('button', { name: 'Load more' }));
  screen.getByRole('button', { name: 'Elsewhere' }).focus();
  rerender(page(false));
  expect(screen.getByRole('button', { name: 'Elsewhere' })).toHaveFocus();
});
