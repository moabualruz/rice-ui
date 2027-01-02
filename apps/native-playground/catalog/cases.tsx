import { FeedbackProvider, useEditHistory, useFeedback } from '@moabualruz/rice-ui-core';
import { normalizeUserProfile } from '@moabualruz/rice-ui-core/auth/profile';
import { pageWindow } from '@moabualruz/rice-ui-core/data';
import { type FederationState, federationRows, readPanelRecord } from '@moabualruz/rice-ui-core/federation';
import {
  type ApiError,
  AppShell,
  Attribution,
  AuthLayout,
  AuthNotice,
  Avatar,
  Badge,
  Banner,
  BarChart,
  Button,
  Checkbox,
  CommandPalette,
  ConfigForm,
  ConfirmDialog,
  CountRows,
  CountText,
  VirtualList as CursorPagedList,
  columnHelper,
  createToastQueue,
  DataTable,
  DateField,
  DateTimeField,
  DeviceFeedback,
  Dialog,
  Diff,
  DownloadAction,
  Drawer,
  EditHistoryControls,
  EmptyState,
  ErrorState,
  EvidencePanel,
  ExplainTree,
  FederationPanel,
  FreshnessBadge,
  GraphOutline,
  Histogram,
  I18nProvider,
  Icon,
  IconButton,
  IdentityProviderList,
  Illustration,
  ImpactPreview,
  InlineStatus,
  IntegrationTile,
  KeyboardHint,
  LineChart,
  LoadMore,
  LocaleSwitcher,
  LoginForm,
  LogViewer,
  Menu,
  MetricTile,
  MoneyField,
  Notice,
  PageDiagnostics,
  PageHeading,
  PageNavigation,
  PageSection,
  PageStatus,
  PageText,
  Pagination,
  PartialBanner,
  ProgressIndicator,
  Radio,
  RadioGroup,
  RatioBar,
  RedactedValue,
  ScrollRegion,
  SearchResults,
  SecretField,
  Select,
  Skeleton,
  Slider,
  StackedRatioBar,
  StatusMatrix,
  Switch,
  Tabs,
  TaskCard,
  TextField,
  Timeline,
  ToastRegion,
  Tooltip,
  UserProfileForm,
  useAnnounceStatus,
  useKeyboardInsetScroll,
  useNavigationOptions,
  useTextScale,
  useTheme,
  vibrationHaptics,
  Wizard,
} from '@moabualruz/rice-ui-native';
import { type ReactElement, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import federationFixture from '../../../packages/core/test/fixtures/federation-v1/panel-review-with-pending.json';
import { EDITOR_CASES } from './editors';
import { EVENTS, EXPLAIN_NODES, effective, GRAPH_EDGES, GRAPH_NODES, HOSTILE_LINES, IMPACT_CATEGORIES, LOG_LINES, PATCH, schema, steps, values } from './fixtures';
import meta from './meta.json';

// convention-ok: catalog fixture copy, the product side of the i18n contract
const ARABIC_PAGINATION = { 'pagination.name': 'التنقل بين الصفحات', 'pagination.previous': 'الصفحة السابقة', 'pagination.next': 'الصفحة التالية' };
// convention-ok: catalog fixture copy, the product side of the i18n contract
const ARABIC_PAGE_STATUS = { 'pageStatus.name': 'الحالة' };
// convention-ok: catalog fixture copy, the product side of the i18n contract
const ARABIC_DATA_TABLE = { 'dataTable.selectAll': 'تحديد الكل', 'dataTable.selectRow': 'تحديد {label}' };

// The authentication fixtures: two providers, three languages and a small user profile.
const AUTH_PROVIDERS = [
  { alias: 'github', displayName: 'GitHub' },
  { alias: 'corp', displayName: 'Corporate SSO' },
];
// convention-ok: catalog fixture copy, each language named in its own language
const AUTH_LOCALES = [
  { tag: 'en', label: 'English' },
  { tag: 'de', label: 'Deutsch' },
  { tag: 'ar', label: 'العربية' },
];
const AUTH_PROFILE = normalizeUserProfile(
  [
    { name: 'email', displayName: 'Email', required: true, validators: { email: {} }, value: 'ada@example.invalid' },
    { name: 'firstName', displayName: 'First name', required: true, group: 'personal' },
  ],
  { groups: [{ name: 'personal', displayHeader: 'Personal details' }] },
);

// A sample product drawing for the Illustration slot, in a theme-neutral gray.
const HOUSE = {
  size: [160, 120],
  viewBox: [0, 0, 160, 120],
  shapes: [
    { d: 'M20 100h120', fill: 'none', stroke: 'gray', strokeWidth: 2, strokeLinecap: 'round' },
    { d: 'M40 100V60l40-30 40 30v40', fill: 'none', stroke: 'gray', strokeWidth: 2, strokeLinejoin: 'round' },
  ],
} as const;

// The logical icons beside their names: in an Arabic provider back and previous point right, next and forward left.
function LogicalIcons() {
  return (
    <View style={{ gap: 8 }}>
      {(['back', 'previous', 'next', 'disclosure', 'forward'] as const).map((name) => (
        <View key={name} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Icon name={name} size={24} />
          <Text>{name}</Text>
        </View>
      ))}
    </View>
  );
}

function RunTabs() {
  const [value, setValue] = useState('runs');
  return (
    <Tabs
      label="Run views"
      value={value}
      onChange={setValue}
      items={[
        { id: 'runs', label: 'Runs', content: <Text>Forty finished in the last hour</Text> },
        { id: 'logs', label: 'Logs', content: <Text>Log lines of the selected run</Text> },
        { id: 'old', label: 'Archived', disabled: true, content: <Text>Old runs</Text> },
      ]}
    />
  );
}

function RunViews() {
  const [value, setValue] = useState('runs');
  return (
    <PageNavigation
      label="Run views"
      value={value}
      onChange={setValue}
      views={[
        { id: 'runs', label: 'Runs' },
        { id: 'logs', label: 'Logs' },
      ]}
    />
  );
}

function TextScale() {
  return <Text>Text scale: {useTextScale()}</Text>;
}

const federationPanel = readPanelRecord(federationFixture, federationFixture.project);
const federationStates: FederationState[] = ['ok', 'stale', 'pending', 'unavailable', 'denied', 'unsupported-version'];
const federationStateRows = federationStates.map((state) => ({
  key: state,
  product: 'rice-review',
  kind: 'source' as const,
  label: `${state} source`,
  state,
  count: 'unknown' as const,
  denominator: 'unknown' as const,
  unit: 'reports',
}));

type Run = { id: string; name: string; ms: number };
const rows: Run[] = [
  { id: 'a', name: 'build', ms: 420 },
  { id: 'b', name: 'lint', ms: 90 },
  { id: 'c', name: 'deploy', ms: 1300 },
  { id: 'd', name: 'test', ms: 2210 },
];
const h = columnHelper<Run>();
const columns = h.columns([h.accessor('name', { header: 'Name', sortFn: 'text' }), h.accessor('ms', { header: 'ms' })]);

const manyRuns: Run[] = Array.from({ length: 9 }, (_, i) => ({ id: `m${i}`, name: `job-${i + 1}`, ms: 100 + i * 7 }));

function SelectableList() {
  return (
    <View style={{ height: 320 }}>
      <DataTable aria-label="Pipeline runs" data={rows} columns={columns} getRowId={(r) => r.id} selectionMode="multiple" getRowLabel={(r) => r.name} />
    </View>
  );
}

function VirtualList() {
  const [count, setCount] = useState(3);
  const [busy, setBusy] = useState(false);
  return (
    <View style={{ height: 420, gap: 8 }}>
      <Text style={{ color: '#888' }}>{`Loaded ${count} of ${manyRuns.length}`}</Text>
      <DataTable
        aria-label="Pipeline runs"
        data={manyRuns.slice(0, count)}
        columns={columns}
        getRowId={(r) => r.id}
        hasMore={count < manyRuns.length}
        isLoadingMore={busy}
        autoLoadMore={false}
        onLoadMore={() => {
          setBusy(true);
          setTimeout(() => {
            setCount((n) => Math.min(manyRuns.length, n + 3));
            setBusy(false);
          }, 300);
        }}
      />
    </View>
  );
}

function VirtualListDemo() {
  const [count, setCount] = useState(2);
  const items = manyRuns.slice(0, count);
  return (
    <View style={{ height: 320, gap: 8 }}>
      <Text>{`Loaded ${count} of ${manyRuns.length}`}</Text>
      <CursorPagedList
        accessibilityLabel="Paged pipeline runs"
        items={items}
        getItemId={(row) => row.id}
        renderItem={(row) => <Text>{row.name}</Text>}
        hasNextPage={count < manyRuns.length}
        autoLoadNextPage={false}
        onLoadNextPage={() => setCount((value) => Math.min(manyRuns.length, value + 2))}
      />
    </View>
  );
}

function RefreshableList() {
  const [times, setTimes] = useState(0);
  const [busy, setBusy] = useState(false);
  return (
    <View style={{ height: 320, gap: 8 }}>
      <Text style={{ color: '#888' }}>{`Refreshed ${times} times`}</Text>
      <DataTable
        aria-label="Pipeline runs"
        data={rows}
        columns={columns}
        getRowId={(r) => r.id}
        isRefreshing={busy}
        onRefresh={() => {
          setBusy(true);
          setTimeout(() => {
            setTimes((n) => n + 1);
            setBusy(false);
          }, 600);
        }}
      />
    </View>
  );
}

const API_ERROR: ApiError = {
  class: 'unavailable-backend',
  code: 'index-offline',
  message: 'The index did not answer.',
  correlationId: 'req-7f3a',
  retry: { retryable: true, afterSeconds: 30 },
};

function PagedWindow() {
  const [page, setPage] = useState(1);
  const window = pageWindow({ page, pageSize: 50, total: { state: 'observed', value: 120 }, loaded: page < 3 ? 50 : 20 });
  return <Pagination window={window} onPrevious={() => setPage((p) => p - 1)} onNext={() => setPage((p) => p + 1)} />;
}

function Confirm({ role, title, body }: { role: 'dialog' | 'alertdialog'; title: string; body: string }) {
  const [open, setOpen] = useState(true);
  return (
    <View>
      <Button onPress={() => setOpen(true)}>Show dialog</Button>
      <Dialog
        visible={open}
        role={role}
        title={title}
        onRequestClose={() => setOpen(false)}
        actions={
          <>
            <Button onPress={() => setOpen(false)}>Cancel</Button>
            <Button variant="danger" onPress={() => setOpen(false)}>
              Confirm
            </Button>
          </>
        }
      >
        {body}
      </Dialog>
    </View>
  );
}

// The overlay demos open from a button, so the catalog page itself is never covered; the Maestro overlay flow
// (.maestro/overlays.yaml) opens, uses and closes each one.
function SheetDemo() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<View>(null);
  return (
    <View>
      <Button ref={trigger} onPress={() => setOpen(true)}>
        Open filters
      </Button>
      <Drawer visible={open} title="Filters" onClose={() => setOpen(false)} returnFocusRef={trigger}>
        <Text style={{ color: '#888' }}>Show only runs that failed in the last 24 hours.</Text>
      </Drawer>
    </View>
  );
}

const MENU = [
  {
    id: 'main',
    items: [
      { id: 'open', label: 'Open run' },
      { id: 'copy', label: 'Copy link', isDisabled: true },
    ],
  },
  { id: 'danger', title: 'Danger zone', items: [{ id: 'delete', label: 'Delete run', tone: 'danger' as const }] },
];

function MenuDemo() {
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState('none');
  const trigger = useRef<View>(null);
  return (
    <View style={{ gap: 8 }}>
      <Button ref={trigger} onPress={() => setOpen(true)}>
        Run actions
      </Button>
      <Text style={{ color: '#888' }}>{`Last action: ${last}`}</Text>
      <Menu visible={open} title="Run actions" sections={MENU} returnFocusRef={trigger} onRequestClose={() => setOpen(false)} onAction={setLast} />
    </View>
  );
}

function ConfirmDemo({ typed }: { typed?: string }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const trigger = useRef<View>(null);
  return (
    <View style={{ gap: 8 }}>
      <Button ref={trigger} variant="danger" onPress={() => setOpen(true)}>
        Delete generation
      </Button>
      <Text style={{ color: '#888' }}>{done ? 'Deleted generation 42' : 'Generation 42 exists'}</Text>
      <ConfirmDialog
        visible={open}
        title="Delete generation 42"
        destructive
        confirmText={typed}
        returnFocusRef={trigger}
        preview={
          <View>
            <Text>3 derived indexes</Text>
            <Text>12 linked bindings in other products</Text>
          </View>
        }
        onConfirm={() => {
          setDone(true);
          setOpen(false);
        }}
        onRequestClose={() => setOpen(false)}
      >
        This removes the generation and cannot be undone.
      </ConfirmDialog>
    </View>
  );
}

function ToastDemo() {
  const [queue] = useState(() => createToastQueue());
  return (
    <View style={{ gap: 8, minHeight: 420 }}>
      <Button onPress={() => queue.show({ title: 'Export ready', description: 'audit.csv is in your downloads.', tone: 'success' })}>Show status</Button>
      <Button onPress={() => queue.show({ title: 'Export failed', description: 'The disk is full.', tone: 'danger' })}>Show error</Button>
      <Button onPress={() => queue.show({ title: 'Run removed', action: { label: 'Undo', onAction: () => undefined } })}>Show undo</Button>
      <ToastRegion queue={queue} placement="inline" />
    </View>
  );
}

function HistoryProbe() {
  const h = useEditHistory();
  const n = h.undoCount + 1;
  return (
    <View style={{ gap: 8 }}>
      <Button onPress={() => h.commit({ label: `Edit ${n}`, changes: [{ field: 'name', before: String(n - 1), after: String(n) }] })}>Make an edit</Button>
      <EditHistoryControls canUndo={h.canUndo} canRedo={h.canRedo} onUndo={h.undo} onRedo={h.redo} undoAction={h.nextUndo?.label} redoAction={h.nextRedo?.label} />
    </View>
  );
}

function HapticsProbe() {
  const [queue] = useState(() => createToastQueue());
  const [adapter] = useState(() => ({ haptic: vibrationHaptics, toast: queue.show }));
  return (
    <FeedbackProvider adapter={adapter}>
      <View style={{ gap: 8, minHeight: 240 }}>
        <HapticButton />
        <ToastRegion queue={queue} placement="inline" />
      </View>
    </FeedbackProvider>
  );
}

function HapticButton() {
  const feedback = useFeedback();
  return <Button onPress={() => feedback.notify({ title: 'Route saved', tone: 'success' })}>Save with feedback</Button>;
}

function AnnounceProbe() {
  useAnnounceStatus('Draft saved', 0, { announceInitial: false });
  return <Text accessibilityLiveRegion="polite">Draft saved</Text>;
}

function NavOptionsProbe() {
  const options = useNavigationOptions();
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: '#888' }}>{`Header tint ${options.stack.headerTintColor}`}</Text>
      <Text style={{ color: '#888' }}>{`Tab active tint ${options.tabs.tabBarActiveTintColor}`}</Text>
    </View>
  );
}

function Tokens() {
  const t = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: t.fg }}>{`Token bg ${t.bg}`}</Text>
      <Text style={{ color: t.fg }}>{`Token accent ${t.accent}`}</Text>
    </View>
  );
}

// A scroll area of fields with keyboard avoidance: on a device, focus the last field and the keyboard lifts it into view.
function KeyboardInsetDemo() {
  const scroll = useKeyboardInsetScroll();
  return (
    <ScrollView {...scroll} style={{ height: 320 }}>
      {['Street', 'City', 'Postal code', 'Country', 'Delivery note'].map((label) => (
        <TextField key={label} label={label} />
      ))}
    </ScrollView>
  );
}

function Stateful<T>({ initial, children }: { initial: T; children: (value: T, set: (v: T) => void) => ReactElement }) {
  const [value, set] = useState(initial);
  return children(value, set);
}

// A fixed clock keeps the status components' text the same on every run.
const NOW = Date.UTC(2026, 9, 12, 14, 0, 0);
const MIN = 60_000;
const freshAt = (ago: number) => ({ now: NOW, budgetMs: 5 * MIN, observedAt: NOW - ago });

const ZONES = [
  { id: 'America/Toronto', label: 'Toronto' },
  { id: 'UTC', label: 'UTC' },
];

const FORMATS = [
  { id: 'json', label: 'JSON' },
  { id: 'html', label: 'HTML' },
];

// One renderer per case of meta.json, under the same keys.
export const CASES: Record<string, Record<string, () => ReactElement>> = {
  ...EDITOR_CASES,
  Attribution: {
    default: () => <Attribution owner={{ name: 'Mo', kind: 'human' }} delegate={{ name: 'build-agent-7', kind: 'agent' }} />,
  },
  Badge: {
    tones: () => (
      <View style={{ gap: 8 }}>
        <Badge tone="success">Healthy</Badge>
        <Badge tone="warn">Needs attention</Badge>
        <Badge tone="danger">Failed</Badge>
        <Badge tone="neutral">Idle</Badge>
      </View>
    ),
  },
  Button: {
    default: () => <Button>Save changes</Button>,
    primary: () => <Button variant="primary">Create run</Button>,
    ghost: () => <Button variant="ghost">Skip for now</Button>,
    danger: () => <Button variant="danger">Delete run</Button>,
    disabled: () => <Button disabled>Not available</Button>,
  },
  Checkbox: {
    states: () => (
      <View>
        <Checkbox label="Send me a summary" isSelected />
        <Checkbox label="Notify me" />
        <Checkbox label="Some repositories" isIndeterminate />
      </View>
    ),
  },
  ConfigForm: {
    default: () => (
      <View style={{ height: 520 }}>
        <ConfigForm accessibilityLabel="Review configuration" schema={schema} valuesSchema={values} effective={effective} />
      </View>
    ),
  },
  DataTable: {
    default: () => (
      <View style={{ height: 240 }}>
        <DataTable aria-label="Pipeline runs" data={rows} columns={columns} getRowId={(r) => r.id} />
      </View>
    ),
    sorted: () => (
      <View style={{ height: 240 }}>
        <DataTable aria-label="Pipeline runs" data={rows} columns={columns} getRowId={(r) => r.id} initialSorting={[{ id: 'ms', desc: true }]} />
      </View>
    ),
    empty: () => (
      <View style={{ height: 240 }}>
        <DataTable aria-label="Pipeline runs" data={[]} columns={columns} getRowId={(r: Run) => r.id} empty="No runs yet" />
      </View>
    ),
    selectable: () => <SelectableList />,
    paged: () => <VirtualList />,
    refreshable: () => <RefreshableList />,
    loading: () => (
      <View style={{ height: 200 }}>
        <DataTable aria-label="Pipeline runs" data={[]} columns={columns} getRowId={(r: Run) => r.id} isLoading />
      </View>
    ),
    restricted: () => (
      <View style={{ height: 160 }}>
        <DataTable aria-label="Pipeline runs" data={rows} columns={columns} getRowId={(r) => r.id} restricted />
      </View>
    ),
    rowActions: () => (
      <View style={{ height: 420 }}>
        <DataTable
          aria-label="Pipeline runs"
          data={rows}
          columns={columns}
          getRowId={(r) => r.id}
          layout="cards"
          rowActions={(r) => [{ id: 'retry', label: 'Retry', onPress: () => undefined, deniedReason: r.id === 'a' ? 'Only failed runs retry' : undefined }]}
        />
      </View>
    ),
    cards: () => (
      <View style={{ height: 420 }}>
        <DataTable aria-label="Pipeline runs" data={rows} columns={columns} getRowId={(r) => r.id} layout="cards" selectionMode="multiple" getRowLabel={(r) => r.name} />
      </View>
    ),
    arabicRtl: () => (
      <View style={{ height: 320 }}>
        <I18nProvider locale="ar" messages={ARABIC_DATA_TABLE}>
          <DataTable aria-label="Pipeline runs" data={rows} columns={columns} getRowId={(r) => r.id} selectionMode="multiple" getRowLabel={(r) => r.name} />
        </I18nProvider>
      </View>
    ),
    failed: () => (
      <View style={{ height: 320 }}>
        <DataTable aria-label="Pipeline runs" data={[]} columns={columns} getRowId={(r: Run) => r.id} error={API_ERROR} onRetry={() => undefined} />
      </View>
    ),
  },
  DownloadAction: {
    default: () => (
      <DownloadAction info={{ format: 'csv', bytes: 2048, rows: 1204 }} onDownload={() => undefined}>
        Download audit export
      </DownloadAction>
    ),
  },
  EmptyState: {
    default: () => <EmptyState title="No runs yet">Runs appear when a pipeline starts.</EmptyState>,
    filtered: () => <EmptyState title="No runs yet" filtered onClearFilters={() => undefined} />,
  },
  ErrorState: {
    default: () => <ErrorState error={API_ERROR} onRetry={() => undefined} />,
  },
  Menu: {
    default: () => <MenuDemo />,
  },
  CountRows: {
    default: () => (
      <CountRows
        rows={[
          { label: 'Waiting', count: 2 },
          { label: 'Running', count: 8 },
          { label: 'Failed', count: 0 },
        ]}
      />
    ),
    arabicRtl: () => (
      <I18nProvider locale="ar-EG">
        <CountRows
          rows={[
            { label: 'قيد الانتظار', count: 2 },
            { label: 'قيد التنفيذ', count: 8 },
          ]}
        />
      </I18nProvider>
    ),
  },
  CountText: {
    counts: () => (
      <View style={{ gap: 8 }}>
        <CountText count={{ state: 'observed', value: 0 }} unit="events" />
        <CountText count={{ state: 'observed', value: 1204 }} unit="events" />
        <CountText count={{ state: 'unavailable' }} />
      </View>
    ),
  },
  ConfirmDialog: {
    default: () => <ConfirmDemo />,
    typed: () => <ConfirmDemo typed="gen-42" />,
  },
  VirtualList: {
    default: () => <VirtualListDemo />,
  },
  Dialog: {
    open: () => <Confirm role="dialog" title="Delete the item" body="This removes the item and its history." />,
    alert: () => <Confirm role="alertdialog" title="Discard the draft" body="Unsaved changes are lost." />,
  },
  EvidencePanel: {
    default: () => (
      <EvidencePanel
        read={[
          { id: 'r1', label: 'Build log', revision: 'a1b2c3d' },
          { id: 'r2', label: 'Test report' },
        ]}
        reliedOn={[
          { id: 'r2', label: 'Test report' },
          { id: 'x', label: 'Signed attestation' },
        ]}
      />
    ),
  },
  FreshnessBadge: {
    fresh: () => <FreshnessBadge {...freshAt(2 * MIN)} />,
    stale: () => <FreshnessBadge {...freshAt(3 * 3_600_000)} />,
  },
  Tooltip: {
    default: () => (
      <Tooltip label="Re-run the failed jobs">
        <Button>Retry</Button>
      </Tooltip>
    ),
  },
  IntegrationTile: {
    default: () => <IntegrationTile product="Gateway" version="1.4.2" scope="read: work, evidence" permissionEpoch={12} pendingDeliveries={3} freshness={freshAt(MIN)} />,
  },
  BarChart: {
    default: () => (
      <BarChart
        label="Runs per day"
        labels={['Mon', 'Tue', 'Wed', 'Thu']}
        series={[
          { name: 'Passed', values: [12, 18, null, 22] },
          { name: 'Failed', values: [2, 1, 4, 3] },
        ]}
        yTitle="Runs"
        xTitle="Day"
        width={300}
      />
    ),
    diverge: () => (
      <BarChart
        label="Passed and failed runs"
        labels={['Mon', 'Tue', 'Wed', 'Thu']}
        mode="diverge"
        series={[
          { name: 'Passed', values: [12, 18, null, 22] },
          { name: 'Failed', values: [2, 1, 4, 3] },
        ]}
        yTitle="Runs"
        xTitle="Day"
        width={300}
      />
    ),
  },
  Histogram: {
    default: () => (
      <Histogram label="Build time distribution" xTitle="Seconds" values={[12, 14, 15, 15, 18, 22, 25, 25, 25, 31, 40, 95, null]} min={0} max={60} bins={6} unit=" s" width={300} />
    ),
  },
  StackedRatioBar: {
    default: () => (
      <StackedRatioBar
        label="Checks of the last run"
        segments={[
          { id: 'p', label: 'Passed', count: 42 },
          { id: 'f', label: 'Failed', count: 5 },
        ]}
        unknown={3}
        width={300}
      />
    ),
  },
  LineChart: {
    series: () => (
      <LineChart
        label="Disk use over a week"
        labels={['Mon', 'Tue', 'Wed', 'Thu', 'Fri']}
        series={[{ name: 'Disk used', values: [52, 58, null, 81, 88], area: true }]}
        yTitle="Percent"
        xTitle="Day"
        unit="%"
        bands={[{ id: 'watch', name: 'Watch', from: 70, to: 85, tone: 'warn' }]}
        width={300}
      />
    ),
    line: () => (
      <LineChart accessibilityLabel="Build time fell from 9 to 3 minutes over 5 days" values={[9, 7, 6, 4, 3]} labels={['Mon', 'Tue', 'Wed', 'Thu', 'Fri']} width={320} />
    ),
  },
  MetricTile: {
    default: () => <MetricTile label="Runners online" value={7} denominator={10} freshness={freshAt(MIN)} />,
    unavailable: () => <MetricTile label="Runners online" value={0} state="unavailable" freshness={freshAt(MIN)} />,
  },
  LoadMore: {
    default: () => <LoadMore hasMore onLoadMore={() => undefined} summary="50 of 4213 loaded" />,
    allLoaded: () => <LoadMore hasMore={false} onLoadMore={() => undefined} summary="4213 of 4213 loaded" />,
  },
  Pagination: {
    default: () => <PagedWindow />,
  },
  // The kit i18n and RTL contract (docs/i18n.md): a product's Arabic catalog through I18nProvider, laid out right to left.
  I18nProvider: {
    arabicRtl: () => (
      <I18nProvider locale="ar" messages={ARABIC_PAGINATION}>
        <Pagination window={pageWindow({ page: 2, pageSize: 50, total: { state: 'observed', value: 120 }, loaded: 50 })} onPrevious={() => undefined} onNext={() => undefined} />
      </I18nProvider>
    ),
  },
  PartialBanner: {
    default: () => <PartialBanner coverage={{ answered: 3, total: 5, missing: ['gateway', 'billing'], reason: 'Two sources timed out.' }} />,
  },
  RedactedValue: {
    default: () => (
      <View style={{ gap: 8 }}>
        <RedactedValue value={{ redacted: true, reason: 'retention policy' }} />
        <RedactedValue value={{ redacted: true }} />
      </View>
    ),
  },
  SearchResults: {
    partial: () => (
      <SearchResults
        accessibilityLabel="Search results"
        scope="Project Alpha"
        total={{ state: 'unavailable' }}
        coverage={{ answered: 3, total: 5, missing: ['billing', 'gateway'], reason: 'Two sources timed out.' }}
        results={[
          { id: '1', title: 'Build pipeline', snippet: 'matched in the job name', source: 'gateway', scope: 'main' },
          { id: '2', title: 'Lint report', source: 'index' },
        ]}
      />
    ),
    emptyPartial: () => (
      <SearchResults
        accessibilityLabel="Search results"
        scope="Project Alpha"
        total={{ state: 'observed', value: 0 }}
        coverage={{ answered: 1, total: 2, missing: ['index'] }}
        results={[]}
      />
    ),
  },
  Skeleton: {
    default: () => <Skeleton rows={4} label="Loading rows" />,
  },
  NavigationOptions: {
    default: () => <NavOptionsProbe />,
  },
  ProgressIndicator: {
    known: () => <ProgressIndicator label="Uploading the report" value={0.4} valueText="4 of 10 files" />,
    indeterminate: () => <ProgressIndicator label="Checking the route" valueText="Checking the route" size="lg" />,
  },
  InlineStatus: {
    outcomes: () => (
      <View style={{ gap: 8 }}>
        <InlineStatus status={{ kind: 'saving' }} />
        <InlineStatus status={{ kind: 'conflict', reason: 'stale-revision', serverRevision: 12 }} />
        <InlineStatus status={{ kind: 'offline' }} />
      </View>
    ),
  },
  KeyboardHint: {
    physical: () => <KeyboardHint shortcut="Mod+K" platform="other" evidence="physical" spoken={{ apple: 'Command K', other: 'Control K' }} />,
    touch: () => (
      <View style={{ gap: 8 }}>
        <Button>Open search</Button>
        <KeyboardHint shortcut="Mod+K" platform="other" evidence="touch" spoken={{ apple: 'Command K', other: 'Control K' }} />
      </View>
    ),
    arabicRtl: () => (
      <I18nProvider locale="ar">
        <KeyboardHint shortcut="G F" platform="other" evidence="physical" spoken={{ apple: 'G ثم F', other: 'G ثم F' }} />
      </I18nProvider>
    ),
  },
  Banner: {
    errors: () => <Banner kind="errors" errors={[{ id: 'name', label: 'Name', message: 'Enter a name.' }]} onNavigate={() => undefined} />,
    conflict: () => (
      <Banner
        kind="conflict"
        items={[{ field: 'name', label: 'Name', mine: 'North route', current: 'South route' }]}
        serverRevision={12}
        onKeepMine={() => undefined}
        onUseCurrent={() => undefined}
      />
    ),
    recovery: () => <Banner kind="recovery" subject="trip" savedAt="10:00" onRestore={() => undefined} onDiscard={() => undefined} />,
  },
  TaskCard: {
    default: () => (
      <TaskCard
        title="Confirm pickup"
        reference="Trip TR-1042"
        status={{ kind: 'dirty' }}
        owner="Dana"
        deadline="29 Nov"
        nextAction={{ id: 'approve', label: 'Approve', onPress: () => undefined }}
        actions={[{ id: 'reassign', label: 'Reassign', onPress: () => undefined, permission: { kind: 'denied' } }]}
      />
    ),
    pending: () => (
      <TaskCard
        title="Confirm pickup"
        status={{ kind: 'pending', reference: 'op-7f3a' }}
        density="compact"
        actions={[{ id: 'approve', label: 'Approve', onPress: () => undefined }]}
      />
    ),
  },
  EditHistoryControls: {
    default: () => <HistoryProbe />,
  },
  DeviceFeedback: {
    denied: () => <DeviceFeedback status="denied" onRetry={() => undefined} onSettings={() => undefined} onManual={() => undefined} />,
  },
  vibrationHaptics: {
    default: () => <HapticsProbe />,
  },
  AppShell: {
    default: () => (
      <View style={{ height: 120 }}>
        <AppShell insets={{ top: 24, bottom: 16 }}>
          <Text style={{ color: '#888' }}>Content inside the safe area</Text>
        </AppShell>
      </View>
    ),
  },
  CommandPalette: {
    default: () => (
      <View style={{ height: 360 }}>
        <CommandPalette
          autoFocus={false}
          sections={[
            {
              id: 'go',
              title: 'Go to',
              items: [
                { id: 'f', label: 'Frontier', section: 'go' },
                { id: 'r', label: 'Reports', section: 'go' },
              ],
            },
          ]}
          recent={[{ id: 'i1', label: 'Fix the flaky build', section: 'items', description: 'Issue in rice-ui' }]}
          onSelect={() => undefined}
        />
      </View>
    ),
  },
  Notice: {
    tones: () => (
      <View style={{ gap: 8 }}>
        <Notice title="Partial results" tone="info">
          Two of five sources answered.
        </Notice>
        <Notice title="Retention preview" tone="warn">
          1,204 events will be removed.
        </Notice>
        <Notice title="Sync failed" tone="danger">
          The source did not answer in time.
        </Notice>
      </View>
    ),
  },
  RadioGroup: {
    default: () => (
      <Stateful initial={'team' as string | undefined}>
        {(value, set) => (
          <RadioGroup label="Profile" value={value} onValueChange={set}>
            <Radio label="Local" value="local" />
            <Radio label="Team" value="team" />
          </RadioGroup>
        )}
      </Stateful>
    ),
  },
  RatioBar: {
    partial: () => <RatioBar label="Checks passed" ratio={{ numerator: 5, denominator: 10, unknown: 3 }} />,
  },
  SecretField: {
    reference: () => <Stateful initial="openbao://kv/example/forge#token">{(value, set) => <SecretField label="Token reference" value={value} onChange={set} />}</Stateful>,
    raw: () => (
      <Stateful initial="a-credential-pasted-by-mistake">
        {(value, set) => <SecretField label="Token reference" value={value} onChange={set} error="A secret field takes a reference, never the secret itself." />}
      </Stateful>
    ),
  },
  Select: {
    default: () => <Select label="Report format" items={FORMATS} selectedKey={null} onSelectionChange={() => undefined} />,
    chosen: () => <Select label="Report format" items={FORMATS} selectedKey="html" onSelectionChange={() => undefined} />,
  },
  Drawer: {
    default: () => <SheetDemo />,
  },
  Slider: {
    default: () => (
      <Stateful initial={90}>
        {(value, set) => <Slider label="Retention (days)" value={value} onValueChange={set} minimumValue={1} maximumValue={365} format={(v) => `${Math.round(v)} days`} />}
      </Stateful>
    ),
  },
  StatusMatrix: {
    default: () => (
      <StatusMatrix
        accessibilityLabel="Change status"
        items={[
          { id: 'completeness', label: 'Completeness', tone: 'success', word: 'Complete' },
          { id: 'policy', label: 'Policy result', tone: 'danger', word: 'Failed' },
          { id: 'advisory', label: 'Advisory', tone: 'warn', word: 'Review suggested' },
        ]}
      />
    ),
  },
  Switch: {
    off: () => <Stateful initial={false}>{(value, set) => <Switch label="Require TLS" value={value} onValueChange={set} />}</Stateful>,
  },
  TextField: {
    default: () => <TextField label="Display name" />,
    invalid: () => <TextField label="Display name" defaultValue="x" error="Use at least 2 characters." />,
    commit: () => (
      <TextField label="Reference" defaultValue="  RJ 612  " normalize={(raw) => ({ kind: 'ok', value: raw.trim() })} description="Spaces are trimmed when you leave the field." />
    ),
    readOnly: () => <TextField label="Plate" value="RJ 612" isReadOnly readOnlyReason="Set by the carrier." />,
  },
  DateField: {
    default: () => <Stateful initial="2026-03-08">{(value, set) => <DateField label="Departure" value={value} onChange={set} description="The day you leave." />}</Stateful>,
    arabic: () => (
      <I18nProvider locale="ar" messages={{ 'dateField.year': 'السنة', 'dateField.month': 'الشهر', 'dateField.day': 'اليوم' }}>
        <Stateful initial="">{(value, set) => <DateField label="المغادرة" value={value} onChange={set} />}</Stateful>
      </I18nProvider>
    ),
  },
  DateTimeField: {
    default: () => (
      <Stateful initial={{ localDate: '2026-02-01', localTime: '10:30', zone: 'America/Toronto' }}>
        {(value, set) => <DateTimeField label="Pickup" value={value} zones={ZONES} onChange={set} />}
      </Stateful>
    ),
    repeated: () => (
      <Stateful initial={{ localDate: '2026-11-01', localTime: '01:30', zone: 'America/Toronto' }}>
        {(value, set) => <DateTimeField label="Pickup" value={value} zones={ZONES} onChange={set} />}
      </Stateful>
    ),
  },
  MoneyField: {
    default: () => (
      <Stateful initial={{ text: '1250.5', currency: 'USD' }}>
        {(value, set) => <MoneyField label="Amount" value={value} currencies={['USD', 'JOD', 'JPY']} minorUnits={{ JOD: 3 }} onChange={set} />}
      </Stateful>
    ),
    arabic: () => (
      <I18nProvider locale="ar" messages={{ 'moneyField.currency': 'عملة {label}', 'moneyField.exactAmount': 'المبلغ الدقيق: {amount}' }}>
        <Stateful initial={{ text: '١٢٣٫٤٥٦', currency: 'JOD' }}>
          {(value, set) => <MoneyField label="المبلغ" value={value} currencies={['JOD']} minorUnits={{ JOD: 3 }} onChange={set} />}
        </Stateful>
      </I18nProvider>
    ),
  },
  Wizard: {
    default: () => (
      <View style={{ height: 520 }}>
        <Wizard accessibilityLabel="Setup" schema={schema} valuesSchema={values} effective={effective} steps={steps} />
      </View>
    ),
  },
  Toast: {
    default: () => <ToastDemo />,
  },
  FederationPanel: {
    default: () => <FederationPanel view={{ rows: federationRows(federationPanel, Date.parse(federationPanel.sources[0].evaluatedAt)), noSibling: false, loading: false }} />,
    states: () => <FederationPanel view={{ rows: federationStateRows, noSibling: false, loading: false }} />,
    standalone: () => <FederationPanel view={{ rows: [], noSibling: true, loading: false }} />,
  },
  GraphOutline: {
    default: () => (
      <View style={{ height: 400 }}>
        <GraphOutline label="Release graph, text form" nodes={GRAPH_NODES} edges={GRAPH_EDGES} />
      </View>
    ),
    hostile: () => (
      <View style={{ height: 320 }}>
        <GraphOutline label="Hostile graph" nodes={[{ id: 'x', label: 'evil\u202egnp.exe', kind: 'nul\u0000' }]} edges={[]} />
      </View>
    ),
  },
  ExplainTree: {
    default: () => (
      <View style={{ height: 1000 }}>
        <ExplainTree label="Why listen.address is 127.0.0.1:8080" nodes={EXPLAIN_NODES} />
      </View>
    ),
  },
  ImpactPreview: {
    default: () => (
      <View style={{ height: 620 }}>
        <ImpactPreview
          title="Delete the source gateway"
          categories={IMPACT_CATEGORIES}
          advice={[
            { id: 'a', label: 'Cited by documents', relevant: 12, total: 128 },
            { id: 'b', label: 'Filtered by views', relevant: 4 },
          ]}
          onConfirm={() => {}}
          onCancel={() => {}}
          confirmLabel="Delete the source"
        />
      </View>
    ),
    blocked: () => (
      <View style={{ height: 620 }}>
        <ImpactPreview
          title="Delete the source gateway"
          categories={IMPACT_CATEGORIES}
          blockedBy={[{ id: 'r', label: 'Release 0.3.0 is running', reason: 'A release reads the source.' }]}
          onConfirm={() => {}}
          confirmLabel="Delete the source"
        />
      </View>
    ),
  },
  Diff: {
    default: () => (
      <View style={{ height: 400 }}>
        <Diff label="Changes to resolver.ts" patch={PATCH} />
      </View>
    ),
    hostile: () => (
      <View style={{ height: 400 }}>
        <Diff label="Hostile content" before={'ok\n'} after={'evil\u202egnp.exe\nnul\u0000 byte\n<script>alert(1)</script>\n'} />
      </View>
    ),
  },
  LogViewer: {
    default: () => <LogViewer label="Build log, job 4471" lines={LOG_LINES} defaultFollow={false} height={260} />,
    hostile: () => <LogViewer label="Hostile log" lines={HOSTILE_LINES} defaultFollow={false} height={260} />,
  },
  Timeline: {
    default: () => (
      <View style={{ height: 440 }}>
        <Timeline label="Claim and plan history" events={EVENTS} />
      </View>
    ),
  },
  ThemeProvider: {
    tokens: () => <Tokens />,
  },
  // Icons, page roles, Tabs, Avatar and the Illustration slot (docs/icons.md, docs/navigation.md).
  Icon: {
    logical: () => <LogicalIcons />,
    arabicRtl: () => (
      <I18nProvider locale="ar">
        <LogicalIcons />
      </I18nProvider>
    ),
  },
  PageHeading: {
    default: () => (
      <View>
        <PageHeading>Runs</PageHeading>
        <PageHeading level={2}>Failing</PageHeading>
        <PageHeading level={3}>Today</PageHeading>
      </View>
    ),
  },
  PageText: {
    default: () => (
      <View>
        <PageText>Forty runs finished in the last hour.</PageText>
        <PageText variant="support">Updated every minute.</PageText>
      </View>
    ),
  },
  PageSection: {
    default: () => (
      <PageSection label="Recent runs">
        <PageText>Three runs failed and wait for a retry.</PageText>
      </PageSection>
    ),
  },
  PageStatus: {
    default: () => <PageStatus>Last refreshed 12:04</PageStatus>,
    arabicRtl: () => (
      <I18nProvider locale="ar" messages={ARABIC_PAGE_STATUS}>
        <PageStatus>آخر تحديث</PageStatus>
      </I18nProvider>
    ),
  },
  Tabs: {
    default: () => <RunTabs />,
    arabicRtl: () => (
      <I18nProvider locale="ar">
        <Tabs
          label="عروض التشغيل"
          value="runs"
          onChange={() => undefined}
          items={[
            { id: 'runs', label: 'التشغيلات', content: <Text>أربعون تشغيلا</Text> },
            { id: 'logs', label: 'السجلات', content: <Text>السجل</Text> },
          ]}
        />
      </I18nProvider>
    ),
  },
  Avatar: {
    default: () => (
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Avatar name="Ada Lovelace" label="Ada Lovelace" />
        <Avatar name="محمد علي" label="محمد علي" size={56} />
        <Avatar name={null} label="Signed-in user" size={56} />
      </View>
    ),
  },
  Illustration: {
    default: () => (
      <View>
        <Illustration drawing={HOUSE} />
        <Text>A product drawing in the slot</Text>
      </View>
    ),
  },
  useAnnounceStatus: {
    default: () => <AnnounceProbe />,
  },
  PlatformHooks: {
    textScale: () => <TextScale />,
    keyboardInset: () => <KeyboardInsetDemo />,
  },
  IconButton: {
    default: () => (
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <IconButton icon="i-x" label="Close packet" onPress={() => undefined} />
        <IconButton icon="eye" label="Show hidden runs" isPressed onPress={() => undefined} />
        <IconButton icon="more" label="More actions" isDisabled />
      </View>
    ),
  },
  PageNavigation: {
    default: () => <RunViews />,
  },
  ScrollRegion: {
    default: () => (
      <ScrollRegion label="Recent runs" maxHeight={120}>
        {['Run 1 passed', 'Run 2 passed', 'Run 3 failed', 'Run 4 passed', 'Run 5 passed', 'Run 6 passed'].map((row) => (
          <Text key={row}>{row}</Text>
        ))}
      </ScrollRegion>
    ),
  },
  // The in-app authentication screens (docs/auth.md); fixtures only, nothing posts to Keycloak.
  AuthLayout: {
    default: () => (
      <AuthLayout title="Welcome back" realmName="Rice" message={{ tone: 'info', text: 'Your session ended.' }}>
        <Text>Continue with your account</Text>
      </AuthLayout>
    ),
  },
  LoginForm: {
    default: () => (
      <LoginForm identifier="usernameOrEmail" password={false} rememberMe resetPassword={{ label: 'Forgot password?', onPress: () => undefined }} onSubmit={() => undefined} />
    ),
  },
  IdentityProviderList: {
    default: () => <IdentityProviderList providers={AUTH_PROVIDERS} onSelect={() => undefined} />,
  },
  LocaleSwitcher: {
    default: () => <LocaleSwitcher locales={AUTH_LOCALES} current="en" onSelect={() => undefined} />,
  },
  UserProfileForm: {
    default: () => <UserProfileForm fields={AUTH_PROFILE} onSubmit={() => undefined} />,
  },
  AuthNotice: {
    default: () => (
      <AuthNotice tone="success" paragraphs={['Your email address is verified.']} actions={[{ label: 'Back to the app', onPress: () => undefined, variant: 'primary' }]} />
    ),
  },
  PageDiagnostics: {
    default: () => (
      <PageDiagnostics label="Fixture controls">
        <IconButton icon="undo" label="Reset fixture" onPress={() => undefined} />
      </PageDiagnostics>
    ),
  },
};

export const CASE_META: Record<string, Record<string, { expect?: string[]; labels?: string[] }>> = meta;
