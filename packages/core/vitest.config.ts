import { coverageConfigDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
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
