import type { StorybookConfig } from '@storybook/react-vite';
import stylex from '@stylexjs/unplugin';

// StyleX has no Storybook plugin; the catalog reuses the library's own Vite plugin (@stylexjs/unplugin) through
// viteFinal. dev is on only for `storybook dev`, so the production catalog build emits atomic CSS.
// This file is the Storybook recipe a product copies: a product's main file differs only in its `stories` glob
// (`node scripts/check-toolchain.mjs --recipe <product main.ts>` prints any other difference).
const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../src/**/*.stories.@(ts|tsx)', '../../editors/src/web/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-a11y'],
  core: { disableTelemetry: true },
  viteFinal: async (cfg, { configType }) => {
    cfg.plugins = [stylex.vite({ useCSSLayers: true, dev: configType === 'DEVELOPMENT', runtimeInjection: false }), ...(cfg.plugins ?? [])];
    // One stylesheet for the whole catalog: with code splitting the shared atomic rules land in one story's chunk
    // and every other story renders without them.
    cfg.build = { ...cfg.build, cssCodeSplit: false };
    return cfg;
  },
};
export default config;
