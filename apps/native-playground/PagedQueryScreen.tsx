import { clearPagedQueries, createMemoryTokenStore, createSession, invalidatePagedQueries, type PageRequest, usePagedQuery } from '@moabualruz/rice-ui-core';
import { Button, PagedList, useTheme } from '@moabualruz/rice-ui-native';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type InventoryRow = { id: string; label: string; status: string };
const allRows: InventoryRow[] = Array.from({ length: 2_000 }, (_, index) => ({
  id: `inventory-${index + 1}`,
  label: `Synthetic inventory row ${index + 1}`,
  status: index % 3 === 0 ? 'ready' : 'pending',
}));
const pollRows = new Map<string, InventoryRow[]>();
const pollCounts = new Map<string, number>();

async function fetchPollSnapshot(principal: string) {
  const count = pollCounts.get(principal) ?? 0;
  pollCounts.set(principal, count + 1);
  let rows = pollRows.get(principal) ?? allRows.map((row) => ({ ...row, label: `${principal} inventory row ${row.id.slice('inventory-'.length)}` }));
  if (count > 0) {
    rows = rows.map((row, index) => (index === 0 ? { ...row, label: `${row.label.replace(/ refreshed by poll \d+$/, '')} refreshed by poll ${count}` } : row));
    pollRows.set(principal, rows);
  } else if (!pollRows.has(principal)) {
    pollRows.set(principal, rows);
  }
  return { revision: count, rows: [...rows] };
}

export function resetPagedQueryPoller() {
  pollRows.clear();
  pollCounts.clear();
}

export const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const createDemoSession = (principal: string) => {
  const session = createSession({ store: createMemoryTokenStore() });
  void session.authenticate(`synthetic-${principal}`);
  return session;
};

function PagedQueryContent() {
  const theme = useTheme();
  const [principal, setPrincipal] = useState('synthetic-user');
  const [session, setSession] = useState(() => createDemoSession('synthetic-user'));
  const [rows, setRows] = useState(allRows);
  const rowsRef = useRef(rows);
  const nextId = useRef(2_001);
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
    void invalidatePagedQueries(queryClient, 'synthetic-inventory');
  }, [poll.data, principal]);
  const query = usePagedQuery({
    origin: 'https://api.example.test',
    principal,
    scope: 'inventory:read',
    resource: 'synthetic-inventory',
    pageSize: 50,
    retainedPages: 4,
    filter: 'status=ready',
    orderBy: 'label asc',
    session,
    getItemId: (row: InventoryRow) => row.id,
    fetchPage: async ({ page_size, page_token, signal, filter, order_by }: PageRequest) => {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const filtered = filter ? rowsRef.current.filter((row) => row.status === filter.split('=')[1]) : rowsRef.current;
      const ordered = order_by === 'label desc' ? [...filtered].reverse() : filtered;
      const start = page_token ? Number(page_token) : 0;
      const items = ordered.slice(start, start + page_size);
      const next = start + items.length;
      return { items, ...(next < ordered.length ? { next_page_token: String(next) } : {}) };
    },
  });
  const replaceRows = (next: InventoryRow[]) => {
    rowsRef.current = next;
    pollRows.set(principal, next);
    setRows(next);
    void invalidatePagedQueries(queryClient, 'synthetic-inventory');
  };
  const create = () => {
    const id = nextId.current++;
    replaceRows([{ id: `inventory-${id}`, label: `New synthetic inventory row ${id}`, status: 'ready' }, ...rowsRef.current]);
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
    await clearPagedQueries(queryClient, 'synthetic-inventory');
  };
  const switchSession = () => {
    const next = principal === 'synthetic-user' ? 'synthetic-user-2' : 'synthetic-user';
    const nextRows = allRows.map((row) => ({ ...row, label: `${next} inventory row ${row.id.slice('inventory-'.length)}` }));
    rowsRef.current = nextRows;
    pollRows.set(next, nextRows);
    setRows(nextRows);
    setPrincipal(next);
    setSession(createDemoSession(next));
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={{ padding: theme.sp6, gap: theme.sp3 }}>
        <Text role="heading" style={{ color: theme.fg, fontSize: theme.fs5, fontWeight: '700' }}>
          Paged query demo
        </Text>
        <Text style={{ color: theme.fg2 }}>{`Loaded ${query.items.length} rows from ${query.data?.pages.length ?? 0} retained pages`}</Text>
        <Text testID="paged-session" style={{ color: theme.fg2 }}>{`${principal}: ${session.getSnapshot().state}`}</Text>
        <Text testID="paged-poll-status" style={{ color: theme.fg2 }}>
          Polling inventory every 500 ms
        </Text>
        {query.isLoading ? <Text accessibilityRole="progressbar">Loading inventory</Text> : null}
        {query.isError ? (
          <View role="alert">
            <Text style={{ color: theme.danger }}>{String(query.error)}</Text>
            <Button onPress={() => void query.refetch()}>Retry inventory</Button>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.sp2 }}>
          <Button disabled={!active} onPress={create}>
            Create item
          </Button>
          <Button disabled={!active || query.items.length === 0} onPress={update}>
            Update first item
          </Button>
          <Button disabled={!active || query.items.length === 0} onPress={remove}>
            Delete first item
          </Button>
          <Button disabled={!active} onPress={() => void revoke()}>
            Revoke session
          </Button>
          <Button onPress={switchSession}>Switch session</Button>
        </View>
      </View>
      <View style={{ flex: 1, paddingHorizontal: theme.sp6 }}>
        <PagedList
          accessibilityLabel="Synthetic inventory"
          autoLoadNextPage={false}
          items={query.items}
          getItemId={(row) => row.id}
          renderItem={(row) => (
            <View style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ color: theme.fg }}>
                {row.label}, {row.status}
              </Text>
            </View>
          )}
          hasNextPage={!!query.hasNextPage}
          isFetchingNextPage={query.isFetchingNextPage}
          nextPageError={query.isFetchNextPageError ? String(query.error) : undefined}
          onLoadNextPage={() => void query.loadNextPage()}
        />
      </View>
    </SafeAreaView>
  );
}

export function PagedQueryScreen() {
  return (
    <QueryClientProvider client={queryClient}>
      <PagedQueryContent />
    </QueryClientProvider>
  );
}
