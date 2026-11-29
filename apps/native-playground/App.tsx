import { Button, columnHelper, DataTable, Dialog, LineChart, type ThemeMode, type ThemeName, ThemeProvider, useTheme } from '@moabualruz/rice-ui-native';
import { StatusBar } from 'expo-status-bar';
import { lazy, type ReactNode, Suspense, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

// React.lazy defers inactive screen evaluation. Metro may keep these modules in the production bundle; this is not a byte-splitting claim.
const AuthScreen = lazy(() => import('./AuthScreen').then((module) => ({ default: module.AuthScreen })));
const ChartBenchScreen = lazy(() => import('./ChartBenchScreen').then((module) => ({ default: module.ChartBenchScreen })));

const FamilyClientScreen = lazy(() => import('./FamilyClientScreen').then((module) => ({ default: module.FamilyClientScreen })));
const FormsScreen = lazy(() => import('./FormsScreen').then((module) => ({ default: module.FormsScreen })));
const ListScreen = lazy(() => import('./ListScreen').then((module) => ({ default: module.ListScreen })));
const LiveScreen = lazy(() => import('./LiveScreen').then((module) => ({ default: module.LiveScreen })));
const NavScreen = lazy(() => import('./NavScreen').then((module) => ({ default: module.NavScreen })));
const PagedQueryScreen = lazy(() => import('./PagedQueryScreen').then((module) => ({ default: module.PagedQueryScreen })));
const NativeScreenLoading = () => <Text accessibilityRole="progressbar">Loading screen</Text>;
export function NativeScreenBoundary({ children }: { children: ReactNode }) {
  return <Suspense fallback={<NativeScreenLoading />}>{children}</Suspense>;
}
const Catalog = lazy(() => import('./catalog/Catalog').then((module) => ({ default: module.Catalog })));
const EditorsCatalog = lazy(() => import('./catalog/Catalog').then((module) => ({ default: module.EditorsCatalog })));
const FederationCatalog = lazy(() => import('./catalog/Catalog').then((module) => ({ default: module.FederationCatalog })));
const GraphCatalog = lazy(() => import('./catalog/Catalog').then((module) => ({ default: module.GraphCatalog })));
const ViewersCatalog = lazy(() => import('./catalog/Catalog').then((module) => ({ default: module.ViewersCatalog })));

type CatalogScreen = 'catalog' | 'editors' | 'federation' | 'graph' | 'viewers';
function CatalogApp({ screen }: { screen: CatalogScreen }) {
  const Screen = { catalog: Catalog, editors: EditorsCatalog, federation: FederationCatalog, graph: GraphCatalog, viewers: ViewersCatalog }[screen];
  return (
    <Suspense fallback={<NativeScreenLoading />}>
      <Screen />
    </Suspense>
  );
}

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
const h = columnHelper<Run>();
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
          <DataTable accessibilityLabel="Pipeline runs" data={runs} columns={columns} getRowId={(r) => r.id} />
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

// EXPO_PUBLIC_RICE_SCREEN (read at bundle time): live shows the SSE proof, catalog the native catalog, viewers, graph and editors their catalogs, api-list the bounded query demo, list the original full-screen table, nav the tabs, skia the chart bench, forms the form controls, auth the session proof, and anything else the component screen.
function LiveApp() {
  return (
    <SafeAreaProvider>
      <ThemeProvider theme="observatory" mode="dark">
        <SafeAreaView style={{ flex: 1 }}>
          <Suspense fallback={<NativeScreenLoading />}>
            <LiveScreen />
          </Suspense>
        </SafeAreaView>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function ListApp() {
  return (
    <SafeAreaProvider>
      <ThemeProvider theme="observatory" mode="dark">
        <Suspense fallback={<NativeScreenLoading />}>
          <ListScreen />
        </Suspense>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function NavApp() {
  return (
    <SafeAreaProvider>
      <ThemeProvider theme="observatory" mode="dark">
        <Suspense fallback={<NativeScreenLoading />}>
          <NavScreen />
        </Suspense>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function BenchApp() {
  return (
    <SafeAreaProvider>
      <ThemeProvider theme="observatory" mode="dark">
        <Suspense fallback={<NativeScreenLoading />}>
          <ChartBenchScreen />
        </Suspense>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function FormsApp() {
  return (
    <SafeAreaProvider>
      <ThemeProvider theme="observatory" mode="dark">
        <Suspense fallback={<NativeScreenLoading />}>
          <FormsScreen />
        </Suspense>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function AuthApp() {
  return (
    <SafeAreaProvider>
      <ThemeProvider theme="observatory" mode="dark">
        <Suspense fallback={<NativeScreenLoading />}>
          <AuthScreen />
        </Suspense>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function PagedQueryApp() {
  return (
    <SafeAreaProvider>
      <ThemeProvider theme="observatory" mode="dark">
        <Suspense fallback={<NativeScreenLoading />}>
          <PagedQueryScreen />
        </Suspense>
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
          {page === 'client' ? (
            <Suspense fallback={<NativeScreenLoading />}>
              <FamilyClientScreen />
            </Suspense>
          ) : (
            <NativeScreenBoundary>
              <FederationCatalog />
            </NativeScreenBoundary>
          )}
        </SafeAreaView>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const SCREEN = process.env.EXPO_PUBLIC_RICE_SCREEN;
export default SCREEN === 'family-client'
  ? FamilyClientApp
  : SCREEN === 'federation'
    ? () => <CatalogApp screen="federation" />
    : SCREEN === 'auth'
      ? AuthApp
      : SCREEN === 'live'
        ? LiveApp
        : SCREEN === 'catalog'
          ? () => <CatalogApp screen="catalog" />
          : SCREEN === 'viewers'
            ? () => <CatalogApp screen="viewers" />
            : SCREEN === 'graph'
              ? () => <CatalogApp screen="graph" />
              : SCREEN === 'editors'
                ? () => <CatalogApp screen="editors" />
                : SCREEN === 'forms'
                  ? FormsApp
                  : SCREEN === 'api-list'
                    ? PagedQueryApp
                    : SCREEN === 'list'
                      ? ListApp
                      : SCREEN === 'nav'
                        ? NavApp
                        : SCREEN === 'skia'
                          ? BenchApp
                          : ComponentApp;
