import { ThemeProvider } from '@moabualruz/rice-ui-native';
import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import manifest from '../../../packages/web/src/manifest/components.json';
import { Catalog } from './Catalog';
import { CASES } from './cases';
import { catalogProblems, type ManifestEntry, nativeComponents } from './coverage';
import META from './meta.json';

const entries = manifest.components as ManifestEntry[];
const THEMES = ['observatory', 'atelier', 'terminal'] as const;
const MODES = ['dark', 'light'] as const;

afterEach(() => {
  cleanup();
  jest.clearAllTimers();
});

test('selecting a catalog component opens the first case specified by its generated Maestro contract', async () => {
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <Catalog />
    </SafeAreaProvider>,
  );
  await fireEvent.press(screen.getByText('LineChart'));
  expect(screen.getByText('Case: line')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Button component' }));
  expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
});

test('every native component of the manifest has catalog cases with renderers and expected texts, and nothing else is in the catalog', () => {
  expect(catalogProblems(entries, META, CASES)).toEqual([]);
  expect(nativeComponents(entries).sort()).toEqual([
    'AppShell',
    'Attribution',
    'AuthLayout',
    'AuthNotice',
    'Avatar',
    'Badge',
    'Banner',
    'BarChart',
    'Button',
    'Checkbox',
    'CommandPalette',
    'ConfigForm',
    'ConfirmDialog',
    'CountRows',
    'CountText',
    'DataTable',
    'DateField',
    'DateTimeField',
    'DecisionAuthoring',
    'DeviceFeedback',
    'Dialog',
    'Diff',
    'DownloadAction',
    'Drawer',
    'EditHistoryControls',
    'EmptyState',
    'ErrorState',
    'EvidencePanel',
    'ExplainTree',
    'FederationPanel',
    'FreshnessBadge',
    'GraphOutline',
    'Histogram',
    'I18nProvider',
    'Icon',
    'IconButton',
    'IdentityProviderList',
    'Illustration',
    'ImpactPreview',
    'InlineStatus',
    'IntegrationTile',
    'KeyboardHint',
    'LineChart',
    'LoadMore',
    'LocaleSwitcher',
    'LogViewer',
    'LoginForm',
    'Menu',
    'MetricTile',
    'MoneyField',
    'NavigationOptions',
    'Notice',
    'PageDiagnostics',
    'PageHeading',
    'PageNavigation',
    'PageSection',
    'PageStatus',
    'PageText',
    'Pagination',
    'PartialBanner',
    'PlatformHooks',
    'ProgressIndicator',
    'RadioGroup',
    'RatioBar',
    'RedactedValue',
    'ScrollRegion',
    'SearchResults',
    'SecretField',
    'Select',
    'Skeleton',
    'Slider',
    'StackedRatioBar',
    'StatusMatrix',
    'Switch',
    'Tabs',
    'TaskCard',
    'TextField',
    'ThemeProvider',
    'Timeline',
    'Toast',
    'Tooltip',
    'UserProfileForm',
    'VirtualList',
    'Wizard',
    'WorkflowAuthoring',
    'useAnnounceStatus',
    'vibrationHaptics',
  ]);
});

test('negative control: a native export without a case, an orphan case and a case without text are all flagged', () => {
  const extra: ManifestEntry = { name: 'Orphaned', package: '@moabualruz/rice-ui-native', kind: 'component', platforms: { native: { status: 'available' } } };
  expect(catalogProblems([...entries, extra], META, CASES)).toEqual(['Orphaned: a native export in the manifest has no catalog case', 'Orphaned: no renderers']);
  expect(catalogProblems(entries, { ...META, Orphan: { a: { expect: ['x'] } } }, CASES)).toContain('Orphan: in the catalog but not a native component of the manifest');
  expect(catalogProblems(entries, { ...META, Button: { ...META.Button, bare: { expect: [] } } }, CASES)).toEqual(
    expect.arrayContaining(['Button/bare: case has no renderer', 'Button/bare: case expects no text or label']),
  );
  const web: ManifestEntry = { name: 'WebOnly', package: '@moabualruz/rice-ui-web', kind: 'component', platforms: {} };
  expect(nativeComponents([web])).toEqual([]);
});

for (const [component, cases] of Object.entries(META)) {
  for (const [name, meta] of Object.entries(cases)) {
    for (const theme of THEMES) {
      for (const mode of MODES) {
        test(`${component} / ${name} renders its expected texts in ${theme} ${mode}`, async () => {
          const view = CASES[component]?.[name] as () => React.ReactElement;
          await render(
            <ThemeProvider theme={theme} mode={mode} reduceMotion>
              {view()}
            </ThemeProvider>,
          );
          const pattern = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
          for (const text of meta.expect ?? []) expect(screen.getByText(pattern(text), { includeHiddenElements: true })).toBeTruthy();
          for (const label of meta.labels ?? []) {
            const explicit = screen.queryByLabelText(pattern(label), { includeHiddenElements: true });
            expect(explicit ?? screen.getByRole('header', { name: pattern(label), includeHiddenElements: true })).toBeTruthy();
          }
        });
      }
    }
  }
}

test('the committed Maestro flow is the one generated from meta.json', () => {
  const { spawnSync } = require('node:child_process');
  const { mkdtempSync, readFileSync } = require('node:fs');
  const { tmpdir } = require('node:os');
  const { join } = require('node:path');
  const out = join(mkdtempSync(join(tmpdir(), 'rice-catalog-')), 'catalog.yaml');
  const run = spawnSync('node', [join(__dirname, '../.maestro/gen-catalog.mjs')], { env: { ...process.env, CATALOG_OUT: out }, encoding: 'utf8' });
  expect(run.status).toBe(0);
  expect(readFileSync(out, 'utf8')).toBe(readFileSync(join(__dirname, '../.maestro/catalog.yaml'), 'utf8'));
});
