import stylex from '@stylexjs/unplugin';
import react from '@vitejs/plugin-react';
import { configDefaults, coverageConfigDefaults, defineConfig } from 'vitest/config';
import { testTimeouts } from '../../scripts/test-timeouts.ts';

const stylexPlugin = stylex.vite({
  useCSSLayers: true,
  dev: process.env.NODE_ENV === 'development',
  runtimeInjection: false,
  // StyleX runs Babel without `sourceMaps` and hands Vite `map: null`, which Vite reads as "positions
  // unchanged" although Babel reprinted the file: stack traces and coverage then name the wrong lines.
  // Babel lets a plugin's manipulateOptions switch its generator's maps on; babelConfig is documented
  // in the plugin README but missing from its types, hence the spread.
  ...{
    babelConfig: {
      plugins: [
        {
          manipulateOptions: (o: { generatorOpts: { sourceMaps: boolean } }) => {
            o.generatorOpts.sourceMaps = true;
          },
        },
      ],
    },
  },
});
// Vitest runs Vite in middleware mode with no httpServer, so the plugin's configureServer starts a
// 150ms CSS-update interval that is only cleared on httpServer close; it held every test run open for
// the 10s teardown. Tests need only the transform, not the dev CSS server.
if (process.env.VITEST) delete stylexPlugin.configureServer;

// StyleX first, React after (to preserve Fast Refresh). See rice-kb:docs/research/06-frontend-stylex.md.
export default defineConfig({
  plugins: [stylexPlugin, react()],
  // Library build: ES modules plus assets/stylex.css holding the compiled StyleX rules. React and StyleX's
  // runtime stay external; the token constants are inlined at compile time.
  build: {
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: 'index' },
    rollupOptions: {
      external: [
        'react',
        'react/jsx-runtime',
        /^@stylexjs\/stylex/,
        /^react-aria-components/,
        /^@tanstack\/react-table/,
        /^@tanstack\/react-virtual$/,
        /^@moabualruz\/rice-ui-core/,
        /^shiki/,
        /^@xyflow\/react$/,
        /^marked$/,
      ],
    },
  },
  test: {
    ...testTimeouts,
    globals: true,
    exclude: [...configDefaults.exclude, 'e2e/**', 'storybook-static/**'],
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    // Several CI slots share the host. Vitest otherwise uses every visible CPU
    // for each job, starving timer-based interaction tests.
    maxWorkers: process.env.CI ? 4 : undefined,
    // `npm run test:coverage` fails when any file under src drops below 85% statements. Vitest 4 makes
    // AST-aware V8 remapping the default. Exclude test helpers and generated types.
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      exclude: [...coverageConfigDefaults.exclude, 'src/test/**', 'src/index.ts', 'src/**/samples.ts'],
      reporter: ['text'],
      thresholds: { perFile: true, statements: 85 },
    },
  },
});
