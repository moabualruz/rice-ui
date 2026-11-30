import react from '@vitejs/plugin-react';
import { coverageConfigDefaults, defineConfig } from 'vitest/config';
import { testTimeouts } from '../../scripts/test-timeouts.ts';

// Unit tests of the kcContext adapters and every page over Keycloakify's mocks (jsdom, axe). The real-Keycloak proof
// is the separate, opt-in `npm run proof:keycloak` (e2e/), never part of this run.
export default defineConfig({
  plugins: [react()],
  test: {
    ...testTimeouts,
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: './src/test/setup.ts',
    coverage: {
      provider: 'v8',
      include: ['src/login/**'],
      exclude: [...coverageConfigDefaults.exclude, 'src/login/i18n.ts', 'src/login/KcContext.ts'],
      reporter: ['text'],
      thresholds: { perFile: true, statements: 85 },
    },
  },
});
