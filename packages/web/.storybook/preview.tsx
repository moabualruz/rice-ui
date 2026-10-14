import type { Preview } from '@storybook/react-vite';
import { STORY_RENDERED } from 'storybook/internal/core-events';
import { addons } from 'storybook/preview-api';
import '@moabualruz/rice-ui-tokens/themes.css';
import { IconSprite } from '../src/ui/Icon';

// The gate observes the completed story render separately from background addon requests.
addons.getChannel().on(STORY_RENDERED, (id: string) => {
  document.documentElement.dataset.storyRendered = id;
});

const preview: Preview = {
  globalTypes: {
    theme: { description: 'Theme', toolbar: { icon: 'paintbrush', items: ['observatory', 'atelier', 'terminal'], dynamicTitle: true } },
    mode: { description: 'Mode', toolbar: { icon: 'mirror', items: ['dark', 'light'], dynamicTitle: true } },
  },
  initialGlobals: { theme: 'observatory', mode: 'dark' },
  decorators: [
    (Story, ctx) => {
      document.documentElement.dataset.theme = ctx.globals.theme;
      document.documentElement.dataset.mode = ctx.globals.mode;
      return (
        <>
          <IconSprite />
          <Story />
        </>
      );
    },
  ],
  parameters: { layout: 'centered', a11y: { test: 'error' } },
};
export default preview;
