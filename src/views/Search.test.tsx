import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { SearchView } from './Search';
import type { Item } from '../lib/api';

const it_ = (id: string, kind: string, title: string): Item => ({ id, kind, title, status: 'open', blockedBy: 0, unblocks: 0 });
const hits = [it_('iss/1', 'Issue', 'webhook receiver'), it_('iss/2', 'Issue', 'webhook retries'), it_('spec/1', 'Spec', 'webhook spec')];

test('lists the query hits with a kind facet per kind and its count; a facet narrows the rows', async () => {
  const search = vi.fn(async () => hits);
  render(<SearchView q="webhook" onQuery={() => {}} search={search} />);
  await screen.findByRole('heading', { level: 1, name: 'Results for "webhook"' });
  expect(search).toHaveBeenCalledWith('webhook');
  const facets = screen.getByRole('group', { name: 'Filter by kind' });
  expect(within(facets).getAllByRole('button').map((b) => b.textContent)).toEqual(['All kinds 3', 'Issue 2', 'Spec 1']);
  fireEvent.click(within(facets).getByRole('button', { name: 'Spec 1' }));
  expect(screen.getAllByTestId('item-title').map((e) => e.textContent)).toEqual(['webhook spec']);
});

test('submitting the field asks for the new query; an empty query searches nothing', async () => {
  const onQuery = vi.fn();
  const search = vi.fn(async () => hits);
  render(<SearchView q="" onQuery={onQuery} search={search} />);
  await screen.findByText('Type a word to search');
  expect(search).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: ' retries ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  expect(onQuery).toHaveBeenCalledWith('retries');
});

test('ArrowDown in the field selects and focuses the first result; Enter then opens it', async () => {
  const onSelect = vi.fn();
  render(
    <main>
      <SearchView q="webhook" onQuery={() => {}} search={async () => hits} onSelect={onSelect} />
    </main>,
  );
  await screen.findAllByTestId('item-title');
  onSelect.mockClear();
  const field = screen.getByRole('searchbox', { name: 'Search' });
  fireEvent.keyDown(field, { key: 'a' });
  expect(onSelect).not.toHaveBeenCalled();
  fireEvent.keyDown(field, { key: 'ArrowDown' });
  await waitFor(() => expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'iss/1' }), false));
  expect(document.activeElement).toHaveAttribute('data-id', 'iss/1');
});

test('ArrowDown with no results table leaves the field alone', async () => {
  const onSelect = vi.fn();
  render(<SearchView q="nothing" onQuery={() => {}} search={async () => []} onSelect={onSelect} />);
  await screen.findByText('No match for "nothing"');
  fireEvent.keyDown(screen.getByRole('searchbox', { name: 'Search' }), { key: 'ArrowDown' });
  expect(onSelect).not.toHaveBeenCalled();
});

test('the top hit replaces a selection left over from another view; a hit already selected stays', async () => {
  const onSelect = vi.fn();
  const { unmount } = render(<SearchView q="webhook" onQuery={() => {}} search={async () => hits} selectedId="iss/elsewhere" onSelect={onSelect} />);
  await waitFor(() => expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'iss/1' }), false));
  unmount();
  onSelect.mockClear();
  render(<SearchView q="webhook" onQuery={() => {}} search={async () => hits} selectedId="spec/1" onSelect={onSelect} />);
  await screen.findAllByTestId('item-title');
  expect(onSelect).not.toHaveBeenCalled();
});

test('reload repeats the search and preserves the typed field and kind filter', async () => {
  const search = vi.fn(async () => hits);
  const props = { q: 'webhook', onQuery: () => {}, search };
  const { rerender } = render(<SearchView {...props} reload={0} />);
  await screen.findAllByTestId('item-title');
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: 'webhook retries' } });
  fireEvent.click(within(screen.getByRole('group', { name: 'Filter by kind' })).getByRole('button', { name: 'Spec 1' }));

  rerender(<SearchView {...props} reload={1} />);

  await waitFor(() => expect(search).toHaveBeenCalledTimes(2));
  expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('webhook retries');
  expect(within(screen.getByRole('group', { name: 'Filter by kind' })).getByRole('button', { name: 'Spec 1' })).toHaveAttribute('aria-pressed', 'true');
});

test('a scoped search provider replacement clears rows and rejects its delayed predecessor', async () => {
  let resolveRefresh!: (value: Item[]) => void;
  let resolveScope!: (value: Item[]) => void;
  const refresh = new Promise<Item[]>((resolve) => { resolveRefresh = resolve; });
  const next = new Promise<Item[]>((resolve) => { resolveScope = resolve; });
  const search = vi.fn().mockResolvedValueOnce(hits).mockReturnValueOnce(refresh);
  const replacement = vi.fn(() => next);
  const props = { q: 'webhook', onQuery: () => {} };
  const { rerender } = render(<SearchView {...props} search={search} reload={0} />);
  await screen.findAllByTestId('item-title');
  rerender(<SearchView {...props} search={search} reload={1} />);
  expect(screen.getAllByTestId('item-title')).toHaveLength(3);
  rerender(<SearchView {...props} search={replacement} reload={1} />);
  expect(screen.queryByTestId('item-title')).not.toBeInTheDocument();
  await act(async () => resolveRefresh(hits));
  expect(screen.queryByTestId('item-title')).not.toBeInTheDocument();
  await act(async () => resolveScope([it_('iss/new', 'Issue', 'new workspace')]));
  expect(screen.getByTestId('item-title')).toHaveTextContent('new workspace');
});
