import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { usePagedQuery } from '@moabualruz/rice-ui-core';
import { useState } from 'react';

import { LoadMore } from './Pagination';
import { VirtualList } from './VirtualList';

type Row = { id: string; label: string };
const inventory: Row[] = Array.from({ length: 10_000 }, (_, index) => ({ id: `asset-${index + 1}`, label: `Synthetic asset ${index + 1}` }));
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function PagedVirtualQueryContent() {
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
      <header style={{ display: 'flex', gap: 12, padding: 12 }}>
        <label>Filter <input value={filter} onChange={(event) => setFilter(event.target.value)} /></label>
        <span>{`${query.items.length} rows from ${query.data?.pages.length ?? 0} retained pages`}</span>
      </header>
      <VirtualList
        items={query.items}
        accessibilityLabel="Synthetic paged asset inventory"
        getItemKey={(row) => row.id}
        renderItem={(row) => <div style={{ minHeight: 48, padding: 12 }}>{row.label}</div>}
        estimateSize={48}
        overscan={6}
      />
      <LoadMore
        hasMore={!!query.hasNextPage}
        isLoading={query.isFetchingNextPage}
        error={query.isFetchNextPageError ? String(query.error) : undefined}
        onLoadMore={() => void query.loadNextPage()}
      />
    </section>
  );
}

export function PagedVirtualQueryDemo() {
  return <QueryClientProvider client={client}><PagedVirtualQueryContent /></QueryClientProvider>;
}
