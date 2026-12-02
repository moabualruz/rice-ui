import { defineConfig } from '@playwright/test';
import { catalogBudgets, catalogEngines, catalogWorkers } from './e2e/timeouts';

// The catalog is served from storybook-static on CATALOG_PORT (6007 by default). A CI shard sets its own port so
// shards that share a runner host never clash.
const port = Number(process.env.CATALOG_PORT ?? 6007);

const ENGINES = catalogEngines();

export default defineConfig({
  testDir: 'e2e',
  timeout: catalogBudgets.test,
  globalTimeout: catalogBudgets.global,
  expect: { timeout: catalogBudgets.wait },
  fullyParallel: true,
  // No blanket retry: the only retry the gate allows is the known 'Axe is already running' race, inside the axe
  // spec (e2e/catalog.ts withAxeRetry), and every retry is counted in the job summary.
  retries: 0,
  globalSetup: './e2e/global-setup.ts',
  workers: catalogWorkers(),
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    actionTimeout: catalogBudgets.wait,
    navigationTimeout: catalogBudgets.wait,
    launchOptions: { timeout: catalogBudgets.wait },
  },
  webServer: {
    timeout: catalogBudgets.wait,
    command: `node scripts/serve-static.mjs storybook-static ${port}`,
    url: `http://127.0.0.1:${port}/index.json`,
    reuseExistingServer: !process.env.CI,
  },
  // Each selected engine runs the same catalog and family interaction specs. CI selects one engine per job and shards its native list.
  projects: ENGINES.map((name) => ({
    name,
    use: {
      browserName: name,
      ...(name === 'firefox'
        ? {
            launchOptions: {
              timeout: catalogBudgets.wait,
              firefoxUserPrefs: {
                'browser.cache.memory.enable': false,
                'browser.sessionhistory.max_entries': 1,
                'browser.sessionhistory.max_total_viewers': 0,
              },
            },
          }
        : {}),
    },
  })),
});
