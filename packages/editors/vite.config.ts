import stylex from '@stylexjs/unplugin';
import react from '@vitejs/plugin-react';
import { coverageConfigDefaults, defineConfig } from 'vitest/config';
import { testTimeouts } from '../../scripts/test-timeouts.ts';

// The web renderers compile like packages/web (see its vite.config.ts for the source map and test-server notes): StyleX
// first, React after. The library build writes dist/web/index.js and dist/web/assets/stylex.css; the headless root,
// the contracts and the native renderers are compiled by tsc (tsconfig.build.json) and native is tested by jest-expo.
const stylexPlugin = stylex.vite({
  useCSSLayers: true,
  dev: process.env.NODE_ENV === 'development',
  runtimeInjection: false,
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
if (process.env.VITEST) delete stylexPlugin.configureServer;

export default defineConfig({
  plugins: [stylexPlugin, react()],
  build: {
    outDir: 'dist/web',
    lib: { entry: 'src/web/index.ts', formats: ['es'], fileName: 'index' },
    rollupOptions: {
      external: [
        'react',
        'react/jsx-runtime',
        /^@stylexjs\/stylex/,
        /^react-aria-components/,
        /^@xyflow\/react/,
        /^@moabualruz\/rice-ui-core/,
        /^@moabualruz\/rice-ui-web/,
        /^@moabualruz\/rice-flow-model/,
        // The headless root is the package's own entry: the web renderers import it instead of bundling a second copy.
        /^@moabualruz\/rice-ui-editors$/,
      ],
    },
  },
  test: {
    ...testTimeouts,
    globals: true,
    environment: 'node',
    include: ['test/**/*.test.{ts,tsx,mjs}', 'src/**/*.test.{ts,tsx}'],
    exclude: ['src/native/**', 'node_modules/**', 'dist/**'],
    setupFiles: './test/setup.ts',
    // Tests run the renderers against the headless source, not the built root.
    alias: [{ find: /^@moabualruz\/rice-ui-editors$/, replacement: new URL('./src/index.ts', import.meta.url).pathname }],
    maxWorkers: process.env.CI ? 4 : undefined,
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      exclude: [...coverageConfigDefaults.exclude, 'src/native/**', 'src/**/index.ts', 'src/**/*.stories.tsx'],
      reporter: ['text'],
      thresholds: { perFile: true, statements: 85 },
    },
  },
});
