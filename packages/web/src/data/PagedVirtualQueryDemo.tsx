import { usePagedQuery } from '@moabualruz/rice-ui-core/data';
import * as stylex from '@stylexjs/stylex';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';

import { x } from '../ui/kit';
import { LoadMore } from './Pagination';
import { VirtualList } from './VirtualList';

type Row = { id: string; label: string };
type PagedVirtualQueryLabels = {
  filter: string;
  listLabel: string;
  summary: (rowCount: number, pageCount: number) => string;
};
const inventory: Row[] = Array.from({ length: 500 }, (_, index) => ({ id: `asset-${index + 1}`, label: `Synthetic asset ${index + 1}` }));
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function PagedVirtualQueryContent({ labels }: { labels: PagedVirtualQueryLabels }) {
  const [filter, setFilter] = useState('');
  const query = usePagedQuery({
    origin: 'https://api.example.test',
    principal: 'storybook-user',
    scope: 'assets:read',
    resource: 'storybook-assets',
    filter,
    pageSize: 100,
    retainedPages: 4,
    getItemId: (row: Row) => row.id,
    fetchPage: async ({ page_size, page_token, signal }) => {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const rows = filter ? inventory.filter((row) => row.label.toLowerCase().includes(filter.toLowerCase())) : inventory;
      const start = page_token ? Number(page_token) : 0;
      const items = rows.slice(start, start + page_size);
      const next = start + items.length;
      return { items, ...(next < rows.length ? { next_page_token: String(next) } : {}) };
    },
  });
  return (
    <section style={{ display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr) auto', height: '100vh' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', gap: 12, padding: 12, minWidth: 0 }}>
        <label style={{ display: 'flex', flexWrap: 'wrap', gap: 8, minWidth: 0, maxWidth: '100%' }}>
          {labels.filter} <input {...stylex.props(x.input)} value={filter} onChange={(event) => setFilter(event.target.value)} />
        </label>
        <span>{labels.summary(query.items.length, query.data?.pages.length ?? 0)}</span>
      </header>
      <VirtualList
        items={query.items}
        accessibilityLabel={labels.listLabel}
        getItemKey={(row) => row.id}
        renderItem={(row) => <div style={{ minHeight: 48, padding: 12 }}>{row.label}</div>}
        estimateSize={48}
        overscan={6}
      />
      <LoadMore
        hasMore={!!query.hasNextPage}
        isLoading={query.isFetchingNextPage}
        error={query.isFetchNextPageError ? String(query.error) : undefined}
        isInitialLoading={query.isLoading}
        initialError={!query.data && query.isError ? String(query.error) : undefined}
        onRetryInitial={() => void query.refetch()}
        onLoadMore={() => void query.loadNextPage()}
      />
    </section>
  );
}

export function PagedVirtualQueryDemo({ labels }: { labels: PagedVirtualQueryLabels }) {
  return (
    <QueryClientProvider client={client}>
      <PagedVirtualQueryContent labels={labels} />
    </QueryClientProvider>
  );
}
