import { defineConfig } from '@playwright/test';

// The catalog is served from storybook-static on CATALOG_PORT (6007 by default). A CI shard sets its own port so
// shards that share a runner host never clash.
const port = Number(process.env.CATALOG_PORT ?? 6007);

const ENGINES = (process.env.PW_ENGINES ?? 'chromium').split(',').map((e) => e.trim()) as ('chromium' | 'firefox' | 'webkit')[];

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  fullyParallel: true,
  // No blanket retry: the only retry the gate allows is the known 'Axe is already running' race, inside the axe
  // spec (e2e/catalog.ts withAxeRetry), and every retry is counted in the job summary.
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${port}` },
  webServer: {
    command: `node scripts/serve-static.mjs storybook-static ${port}`,
    url: `http://127.0.0.1:${port}/index.json`,
    reuseExistingServer: !process.env.CI,
  },
  // Chromium runs every spec. PW_ENGINES=chromium,firefox,webkit adds the other engines (ticket rice-ui-v1/23), which run the keyboard
  // specs and the axe sample of the original stories (engines.spec.ts) and nothing else.
  projects: ENGINES.map((name) => ({ name, use: { browserName: name }, ...(name === 'chromium' ? {} : { testMatch: /(keyboard|engines)\.spec\.ts$/ }) })),
});
