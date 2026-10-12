import type { StorybookConfig } from '@storybook/react-vite';
import stylex from '@stylexjs/unplugin';

// StyleX has no Storybook plugin; the catalog reuses the library's own Vite plugin (@stylexjs/unplugin) through
// viteFinal. dev is on only for `storybook dev`, so the production catalog build emits atomic CSS.
const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-a11y'],
  core: { disableTelemetry: true },
  viteFinal: async (cfg, { configType }) => {
    cfg.plugins = [stylex.vite({ useCSSLayers: true, dev: configType === 'DEVELOPMENT', runtimeInjection: false }), ...(cfg.plugins ?? [])];
    return cfg;
  },
};
export default config;
