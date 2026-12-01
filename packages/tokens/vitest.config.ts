import { defineConfig } from 'vitest/config';
import { testTimeouts, testWorkers } from '../../scripts/test-timeouts.ts';

export default defineConfig({
  test: {
    ...testTimeouts,
    ...testWorkers(),
    environment: 'node',
  },
});
