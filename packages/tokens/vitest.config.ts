import { defineConfig } from 'vitest/config';
import { testTimeouts } from '../../scripts/test-timeouts';

export default defineConfig({
  test: {
    ...testTimeouts,
    environment: 'node',
  },
});
