import { coverageConfigDefaults, defineConfig } from 'vitest/config';
import { testTimeouts } from '../../scripts/test-timeouts.ts';

export default defineConfig({
  test: {
    ...testTimeouts,
    globals: true,
    environment: 'jsdom',
    maxWorkers: process.env.CI ? 4 : undefined,
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      exclude: [...coverageConfigDefaults.exclude, 'src/index.ts'],
      reporter: ['text'],
      thresholds: { perFile: true, statements: 85 },
    },
  },
});
