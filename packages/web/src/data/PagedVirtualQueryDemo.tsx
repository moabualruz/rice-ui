import { clearPagedQueries, createMemoryTokenStore, createSession, invalidatePagedQueries, usePagedQuery } from '@moabualruz/rice-ui-core';
import * as stylex from '@stylexjs/stylex';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { ActionButton } from '../aria/ActionButton';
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
  polling: string;
  sessionState: (principal: string, state: string) => string;
  summary: (rowCount: number, pageCount: number) => string;
};
const inventory: Row[] = Array.from({ length: 500 }, (_, index) => ({ id: `asset-${index + 1}`, label: `Synthetic asset ${index + 1}` }));
const pollRows = new Map<string, Row[]>();
const pollCounts = new Map<string, number>();

async function fetchPollSnapshot(principal: string) {
  const count = pollCounts.get(principal) ?? 0;
  pollCounts.set(principal, count + 1);
  let rows =
    pollRows.get(principal) ?? inventory.map((row) => ({ ...row, label: principal === 'storybook-user' ? row.label : `${principal} asset ${row.id.slice('asset-'.length)}` }));
  if (count > 0) {
    rows = rows.map((row, index) => (index === 0 ? { ...row, label: `${row.label.replace(/ refreshed by poll \d+$/, '')} refreshed by poll ${count}` } : row));
    pollRows.set(principal, rows);
  } else if (!pollRows.has(principal)) {
    pollRows.set(principal, rows);
  }
  return { revision: count, rows: [...rows] };
}

export function resetPagedVirtualQueryPoller() {
  pollRows.clear();
  pollCounts.clear();
}
export const pagedDemoQueryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const createDemoSession = (principal: string) => {
  const session = createSession({ store: createMemoryTokenStore() });
  void session.authenticate(`synthetic-${principal}`);
  return session;
};

function PagedVirtualQueryContent({ labels, initialRect }: { labels: PagedVirtualQueryLabels; initialRect?: { width: number; height: number } }) {
  const [filter, setFilter] = useState('');
  const [principal, setPrincipal] = useState('storybook-user');
  const [session, setSession] = useState(() => createDemoSession('storybook-user'));
  const [rows, setRows] = useState(inventory);
  const rowsRef = useRef(rows);
  const nextId = useRef(501);
  const active = session.getSnapshot().state === 'authenticated';
  const poll = useQuery({
    queryKey: ['paged-demo-poll', principal],
    queryFn: () => fetchPollSnapshot(principal),
    enabled: active,
    refetchInterval: 500,
  });
  const appliedPoll = useRef('');
  useEffect(() => {
    if (!poll.data || poll.data.revision === 0) return;
    const key = `${principal}:${poll.data.revision}`;
    if (appliedPoll.current === key) return;
    appliedPoll.current = key;
    rowsRef.current = poll.data.rows;
    setRows(poll.data.rows);
    void invalidatePagedQueries(pagedDemoQueryClient, 'storybook-assets');
  }, [poll.data, principal]);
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
    pollRows.set(principal, next);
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
  const revoke = async () => {
    await session.invalidate('revoked');
    await clearPagedQueries(pagedDemoQueryClient, 'storybook-assets');
  };
  const switchSession = () => {
    const next = principal === 'storybook-user' ? 'storybook-user-2' : 'storybook-user';
    const nextRows = inventory.map((row) => ({ ...row, label: `${next} asset ${row.id.slice('asset-'.length)}` }));
    rowsRef.current = nextRows;
    pollRows.set(next, nextRows);
    pollCounts.set(next, 0);
    setRows(nextRows);
    setPrincipal(next);
    setSession(createDemoSession(next));
  };
  return (
    <section style={{ display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr) auto', height: '100vh' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', gap: 12, padding: 12, minWidth: 0 }}>
        <label style={{ display: 'flex', flexWrap: 'wrap', gap: 8, minWidth: 0, maxWidth: '100%' }}>
          {labels.filter} <input {...stylex.props(x.input)} value={filter} onChange={(event) => setFilter(event.target.value)} />
        </label>
        <span>{labels.summary(query.items.length, query.data?.pages.length ?? 0)}</span>
        <span>{labels.sessionState(principal, session.getSnapshot().state)}</span>
        <span>{labels.polling}</span>
        <ActionButton small isDisabled={!active} onPress={create}>
          {labels.create}
        </ActionButton>
        <ActionButton small isDisabled={!active || query.items.length === 0} onPress={update}>
          {labels.update}
        </ActionButton>
        <ActionButton small isDisabled={!active || query.items.length === 0} onPress={remove}>
          {labels.delete}
        </ActionButton>
        <ActionButton small isDisabled={!active} onPress={() => void revoke()}>
          {labels.revoke}
        </ActionButton>
        <ActionButton small onPress={switchSession}>
          {labels.switchSession}
        </ActionButton>
      </header>
      <VirtualList
        items={query.items}
        accessibilityLabel={labels.listLabel}
        initialRect={initialRect}
        testId="paged-virtual-list"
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

export function PagedVirtualQueryDemo({ labels, initialRect }: { labels: PagedVirtualQueryLabels; initialRect?: { width: number; height: number } }) {
  return (
    <QueryClientProvider client={pagedDemoQueryClient}>
      <PagedVirtualQueryContent labels={labels} initialRect={initialRect} />
    </QueryClientProvider>
  );
}
