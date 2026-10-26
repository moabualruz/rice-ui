import { clearPagedQueries, createMemoryTokenStore, createSession, invalidatePagedQueries, usePagedQuery } from '@moabualruz/rice-ui-core';
import * as stylex from '@stylexjs/stylex';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { x } from '../ui/kit';
import { LoadMore } from './Pagination';
import { VirtualList } from './VirtualList';

type Row = { id: string; label: string };
type PagedVirtualQueryLabels = {
  filter: string;
  listLabel: string;
  create: string;
  update: string;
  delete: string;
  revoke: string;
  switchSession: string;
  pollRefresh: string;
  sessionState: (principal: string, state: string) => string;
  summary: (rowCount: number, pageCount: number) => string;
};
const inventory: Row[] = Array.from({ length: 500 }, (_, index) => ({ id: `asset-${index + 1}`, label: `Synthetic asset ${index + 1}` }));
export const pagedDemoQueryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const createDemoSession = (principal: string) => {
  const session = createSession({ store: createMemoryTokenStore() });
  void session.authenticate(`synthetic-${principal}`);
  return session;
};

function PagedVirtualQueryContent({ labels }: { labels: PagedVirtualQueryLabels }) {
  const [filter, setFilter] = useState('');
  const [principal, setPrincipal] = useState('storybook-user');
  const [session, setSession] = useState(() => createDemoSession('storybook-user'));
  const [rows, setRows] = useState(inventory);
  const rowsRef = useRef(rows);
  const nextId = useRef(501);
  const query = usePagedQuery({
    origin: 'https://api.example.test',
    principal,
    scope: 'assets:read',
    resource: 'storybook-assets',
    filter,
    pageSize: 100,
    retainedPages: 4,
    session,
    getItemId: (row: Row) => row.id,
    fetchPage: async ({ page_size, page_token, signal }) => {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const currentRows = rowsRef.current;
      const filtered = filter ? currentRows.filter((row) => row.label.toLowerCase().includes(filter.toLowerCase())) : currentRows;
      const start = page_token ? Number(page_token) : 0;
      const items = filtered.slice(start, start + page_size);
      const next = start + items.length;
      return { items, ...(next < filtered.length ? { next_page_token: String(next) } : {}) };
    },
  });
  const replaceRows = (next: Row[]) => {
    rowsRef.current = next;
    setRows(next);
    void invalidatePagedQueries(pagedDemoQueryClient, 'storybook-assets');
  };
  const create = () => {
    const id = nextId.current++;
    replaceRows([{ id: `asset-${id}`, label: `New synthetic asset ${id}` }, ...rowsRef.current]);
  };
  const update = () => {
    const first = query.items[0];
    if (!first) return;
    replaceRows(rowsRef.current.map((row) => (row.id === first.id ? { ...row, label: `${row.label} updated` } : row)));
  };
  const remove = () => {
    const first = query.items[0];
    if (!first) return;
    replaceRows(rowsRef.current.filter((row) => row.id !== first.id));
  };
  const pollRefresh = () => {
    const first = rowsRef.current[0];
    if (!first) return;
    replaceRows([{ ...first, label: `${first.label} refreshed` }, ...rowsRef.current.slice(1)]);
  };
  const revoke = async () => {
    await session.invalidate('revoked');
    await clearPagedQueries(pagedDemoQueryClient, 'storybook-assets');
  };
  const switchSession = () => {
    const next = principal === 'storybook-user' ? 'storybook-user-2' : 'storybook-user';
    const nextRows = inventory.map((row) => ({ ...row, label: `${next} asset ${row.id.slice('asset-'.length)}` }));
    rowsRef.current = nextRows;
    setRows(nextRows);
    setPrincipal(next);
    setSession(createDemoSession(next));
  };
  const active = session.getSnapshot().state === 'authenticated';
  return (
    <section style={{ display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr) auto', height: '100vh' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', gap: 12, padding: 12, minWidth: 0 }}>
        <label style={{ display: 'flex', flexWrap: 'wrap', gap: 8, minWidth: 0, maxWidth: '100%' }}>
          {labels.filter} <input {...stylex.props(x.input)} value={filter} onChange={(event) => setFilter(event.target.value)} />
        </label>
        <span>{labels.summary(query.items.length, query.data?.pages.length ?? 0)}</span>
        <span>{labels.sessionState(principal, session.getSnapshot().state)}</span>
        <button type="button" disabled={!active} onClick={create}>{labels.create}</button>
        <button type="button" disabled={!active || query.items.length === 0} onClick={update}>{labels.update}</button>
        <button type="button" disabled={!active || query.items.length === 0} onClick={remove}>{labels.delete}</button>
        <button type="button" disabled={!active} onClick={() => void revoke()}>{labels.revoke}</button>
        <button type="button" onClick={switchSession}>{labels.switchSession}</button>
        <button type="button" disabled={!active} onClick={pollRefresh}>{labels.pollRefresh}</button>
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
    <QueryClientProvider client={pagedDemoQueryClient}>
      <PagedVirtualQueryContent labels={labels} />
    </QueryClientProvider>
  );
}
