import { defineConfig } from '@playwright/test';

// The real-Keycloak proof (docs/auth.md): opt-in, outside `npm run gate`. Run it with `npm run proof:keycloak`, which
// builds the theme jar first. The global setup starts a disposable Keycloak container and removes it afterwards.
export default defineConfig({
  testDir: 'e2e',
  testMatch: /.*\.spec\.ts$/,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  globalSetup: './e2e/global-setup.ts',
  use: { browserName: 'chromium', actionTimeout: 15_000, navigationTimeout: 30_000 },
});
