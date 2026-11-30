import { coverageConfigDefaults, defineConfig } from 'vitest/config';
import { testTimeouts, testWorkers } from '../../scripts/test-timeouts.ts';

export default defineConfig({
  test: {
    ...testTimeouts,
    ...testWorkers(),
    globals: true,
    environment: 'jsdom',
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      exclude: [...coverageConfigDefaults.exclude, 'src/index.ts'],
      reporter: ['text'],
      thresholds: { perFile: true, statements: 85 },
    },
  },
});
