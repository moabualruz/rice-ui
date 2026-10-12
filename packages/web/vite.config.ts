import { coverageConfigDefaults, defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import stylex from '@stylexjs/unplugin';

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
      plugins: [{ manipulateOptions: (o: { generatorOpts: { sourceMaps: boolean } }) => void (o.generatorOpts.sourceMaps = true) }],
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
  // Dev proxy so the SPA talks to the Go binary (REST + MCP) without CORS.
  server: {
    proxy: {
      '/api': 'http://localhost:8080',
      '/mcp': 'http://localhost:8080',
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    // Several CI slots share the host. Vitest otherwise uses every visible CPU
    // for each job, starving timer-based stream and interaction tests.
    maxWorkers: process.env.CI ? 4 : undefined,
    // `npm run test:coverage` (web-ci, so `just ci`) fails when any file under src drops below 85%
    // statements. Vitest 4 makes AST-aware V8 remapping the default. Exclude test helpers and generated
    // types (schema.d.ts, via the default *.d.ts).
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      exclude: [...coverageConfigDefaults.exclude, 'src/test/**'],
      reporter: ['text'],
      thresholds: { perFile: true, statements: 85 },
    },
  },
});
