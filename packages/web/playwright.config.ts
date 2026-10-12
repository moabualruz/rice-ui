import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  fullyParallel: true,
  // One retry in CI: a loaded shared runner has produced a transient 'Axe is already running' race once.
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:6007' },
  webServer: { command: 'node scripts/serve-static.mjs storybook-static 6007', url: 'http://127.0.0.1:6007/index.json', reuseExistingServer: !process.env.CI },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
