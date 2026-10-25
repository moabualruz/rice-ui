import { invalidatePagedQueries, type PageRequest, usePagedQuery } from '@moabualruz/rice-ui-core';
import { Button, PagedList, useTheme } from '@moabualruz/rice-ui-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type InventoryRow = { id: string; label: string; status: string };
const allRows: InventoryRow[] = Array.from({ length: 2_000 }, (_, index) => ({
  id: `inventory-${index + 1}`,
  label: `Synthetic inventory row ${index + 1}`,
  status: index % 3 === 0 ? 'ready' : 'pending',
}));
export const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

async function fetchPage({ page_size, page_token, signal, filter, order_by }: PageRequest) {
  if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
  const filtered = filter ? allRows.filter((row) => row.status === filter.split('=')[1]) : allRows;
  const ordered = order_by === 'label desc' ? [...filtered].reverse() : filtered;
  const start = page_token ? Number(page_token) : 0;
  const items = ordered.slice(start, start + page_size);
  const next = start + items.length;
  return { items, ...(next < ordered.length ? { next_page_token: String(next) } : {}) };
}

function PagedQueryContent() {
  const theme = useTheme();
  const query = usePagedQuery({
    origin: 'https://api.example.test',
    principal: 'synthetic-user',
    scope: 'inventory:read',
    resource: 'synthetic-inventory',
    pageSize: 50,
    retainedPages: 4,
    filter: 'status=ready',
    orderBy: 'label asc',
    getItemId: (row: InventoryRow) => row.id,
    fetchPage,
  });
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={{ padding: theme.sp6, gap: theme.sp3 }}>
        <Text role="heading" style={{ color: theme.fg, fontSize: theme.fs5, fontWeight: '700' }}>
          Paged query demo
        </Text>
        <Text style={{ color: theme.fg2 }}>{`Loaded ${query.items.length} rows from ${query.data?.pages.length ?? 0} retained pages`}</Text>
        {query.isLoading ? <Text accessibilityRole="progressbar">Loading inventory</Text> : null}
        {query.isError ? (
          <View role="alert">
            <Text style={{ color: theme.danger }}>{String(query.error)}</Text>
            <Button onPress={() => void query.refetch()}>Retry inventory</Button>
          </View>
        ) : null}
        <Button variant="ghost" onPress={() => void invalidatePagedQueries(queryClient, 'synthetic-inventory')}>
          Refresh cached pages
        </Button>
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
