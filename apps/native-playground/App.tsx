import { Button, DataList, Dialog, LineChart, listColumnHelper, type ThemeMode, type ThemeName, ThemeProvider, useTheme } from '@moabualruz/rice-ui-native';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AuthScreen } from './AuthScreen';
import { ChartBenchScreen } from './ChartBenchScreen';
import { Catalog, FederationCatalog, GraphCatalog, ViewersCatalog } from './catalog/Catalog';
import { FamilyClientScreen } from './FamilyClientScreen';
import { FormsScreen } from './FormsScreen';
import { ListScreen } from './ListScreen';
import { LiveScreen } from './LiveScreen';
import { NavScreen } from './NavScreen';

type Run = { id: string; name: string; status: string; ms: number };
const runs: Run[] = [
  { id: 'a', name: 'build', status: 'success', ms: 420 },
  { id: 'b', name: 'lint', status: 'danger', ms: 90 },
  { id: 'c', name: 'deploy', status: 'info', ms: 1300 },
  { id: 'd', name: 'test', status: 'warn', ms: 2210 },
  ...Array.from(
    { length: 200 },
    (_, i): Run => ({
      id: `r${i}`,
      name: `job-${i}`,
      status: 'neutral',
      ms: (i * 37) % 900,
    }),
  ),
];
const h = listColumnHelper<Run>();
const columns = h.columns([h.accessor('name', { header: 'Name', sortFn: 'text' }), h.accessor('status', { header: 'Status', sortFn: 'text' }), h.accessor('ms', { header: 'ms' })]);
const THEMES: ThemeName[] = ['observatory', 'atelier', 'terminal'];

function Screen({ mode, onTheme, onMode }: { mode: ThemeMode; onTheme: () => void; onMode: () => void }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={{ padding: t.sp6, gap: t.sp6 }}>
        <Text role="heading" style={{ color: t.fg, fontSize: t.fs5, fontWeight: '700' }}>
          Rice UI playground
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.sp4 }}>
          <Button onPress={onTheme}>Theme</Button>
          <Button variant="ghost" onPress={onMode}>
            Mode
          </Button>
          <Button variant="primary" onPress={() => setOpen(true)}>
            Open dialog
          </Button>
          <Button variant="danger">Delete</Button>
          <Button disabled>Disabled</Button>
        </View>
        <LineChart accessibilityLabel="Build time fell from 9 to 3 minutes over 5 days" values={[9, 7, 6, 4, 3]} labels={['Mon', 'Tue', 'Wed', 'Thu', 'Fri']} width={340} />
        <View style={{ height: 320 }}>
          <DataList accessibilityLabel="Pipeline runs" data={runs} columns={columns} getRowId={(r) => r.id} />
        </View>
      </ScrollView>
      <Dialog
        visible={open}
        title="Delete the item"
        onRequestClose={() => setOpen(false)}
        actions={
          <>
            <Button onPress={() => setOpen(false)}>Cancel</Button>
            <Button variant="danger" onPress={() => setOpen(false)}>
              Delete
            </Button>
          </>
        }
      >
        This removes the item and its history. It cannot be undone.
      </Dialog>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
    </SafeAreaView>
  );
}

function ComponentApp() {
  const [theme, setTheme] = useState<ThemeName>('observatory');
  const [mode, setMode] = useState<ThemeMode>('dark');
  return (
    <SafeAreaProvider>
      <ThemeProvider theme={theme} mode={mode}>
        <Screen mode={mode} onTheme={() => setTheme(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length] as ThemeName)} onMode={() => setMode(mode === 'dark' ? 'light' : 'dark')} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

// EXPO_PUBLIC_RICE_SCREEN (read at bundle time): live shows the SSE device proof, catalog the owned native catalog, viewers the catalog over the viewers, list the full-screen list, nav the header, tabs and search route, skia the chart drawing bench, forms the
// form controls, configuration form and wizard, anything else the component screen.
function LiveApp() {
  return (
    <SafeAreaProvider>
      <ThemeProvider theme="observatory" mode="dark">
        <SafeAreaView style={{ flex: 1 }}>
          <LiveScreen />
        </SafeAreaView>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function ListApp() {
  return (
    <SafeAreaProvider>
      <ThemeProvider theme="observatory" mode="dark">
        <ListScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function NavApp() {
  return (
    <SafeAreaProvider>
      <ThemeProvider theme="observatory" mode="dark">
        <NavScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function BenchApp() {
  return (
    <SafeAreaProvider>
      <ThemeProvider theme="observatory" mode="dark">
        <ChartBenchScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function FormsApp() {
  return (
    <SafeAreaProvider>
      <ThemeProvider theme="observatory" mode="dark">
        <FormsScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function AuthApp() {
  return (
    <SafeAreaProvider>
      <ThemeProvider theme="observatory" mode="dark">
        <AuthScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function FamilyClientApp() {
  const [page, setPage] = useState<'client' | 'federation'>('client');
  return (
    <SafeAreaProvider>
      <ThemeProvider theme="observatory" mode="dark">
        <SafeAreaView style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row' }}>
            <Button onPress={() => setPage('client')}>Family client</Button>
            <Button onPress={() => setPage('federation')}>Linked context</Button>
          </View>
          {page === 'client' ? <FamilyClientScreen /> : <FederationCatalog />}
        </SafeAreaView>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const SCREEN = process.env.EXPO_PUBLIC_RICE_SCREEN;
export default SCREEN === 'family-client'
  ? FamilyClientApp
  : SCREEN === 'federation'
    ? FederationCatalog
    : SCREEN === 'auth'
      ? AuthApp
      : SCREEN === 'live'
        ? LiveApp
        : SCREEN === 'catalog'
          ? Catalog
          : SCREEN === 'viewers'
            ? ViewersCatalog
            : SCREEN === 'graph'
              ? GraphCatalog
              : SCREEN === 'forms'
                ? FormsApp
                : SCREEN === 'list'
                  ? ListApp
                  : SCREEN === 'nav'
                    ? NavApp
                    : SCREEN === 'skia'
                      ? BenchApp
                      : ComponentApp;
