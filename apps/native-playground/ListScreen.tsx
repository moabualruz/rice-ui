import { Button, DataList, listColumnHelper, useTheme } from '@moabualruz/rice-ui-native';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// The list screen (ticket rice-ui-v1/18), selected with EXPO_PUBLIC_RICE_SCREEN=list: one full-screen DataList with sorting,
// selection, pull to refresh and the load more button, so the gestures run on the list itself and not inside a scrolling
// catalog. The Maestro list flow (.maestro/list.yaml) drives it on the simulator and the emulator.
type Run = { id: string; name: string; ms: number };
const ALL: Run[] = Array.from({ length: 12 }, (_, i) => ({ id: `j${i + 1}`, name: `job-${i + 1}`, ms: 100 + ((i * 37) % 900) }));
const PAGE = 6;
const h = listColumnHelper<Run>();
const columns = h.columns([h.accessor('name', { header: 'Name', sortFn: 'text' }), h.accessor('ms', { header: 'ms' })]);

export function ListScreen() {
  const t = useTheme();
  const [loaded, setLoaded] = useState(PAGE);
  const [busy, setBusy] = useState(false);
  const [refreshed, setRefreshed] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [downloads, setDownloads] = useState(0);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ padding: t.sp6, gap: t.sp3 }}>
        <Text role="heading" style={{ color: t.fg, fontSize: t.fs5, fontWeight: '700' }}>
          Rice UI lists
        </Text>
        <Text style={{ color: t.fg2 }}>{`Loaded ${loaded} of ${ALL.length}`}</Text>
        <Text style={{ color: t.fg2 }}>{`Refreshed ${refreshed} times`}</Text>
        <Button variant="ghost" onPress={() => setDownloads((n) => n + 1)}>{`Export selection (${downloads})`}</Button>
      </View>
      <View style={{ flex: 1, paddingHorizontal: t.sp6 }}>
        <DataList
          accessibilityLabel="Pipeline runs"
          data={ALL.slice(0, loaded)}
          columns={columns}
          getRowId={(r) => r.id}
          getRowLabel={(r) => r.name}
          selectionMode="multiple"
          hasMore={loaded < ALL.length}
          isLoadingMore={busy}
          autoLoadMore={false}
          onLoadMore={() => {
            setBusy(true);
            setTimeout(() => {
              setLoaded((n) => Math.min(ALL.length, n + PAGE));
              setBusy(false);
            }, 300);
          }}
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            setTimeout(() => {
              setRefreshed((n) => n + 1);
              setRefreshing(false);
            }, 600);
          }}
        />
      </View>
    </SafeAreaView>
  );
}
