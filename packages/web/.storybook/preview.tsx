import type { Preview } from '@storybook/react-vite';
import { type ReactNode, useLayoutEffect } from 'react';
import '@moabualruz/rice-ui-tokens/themes.css';
import { IconSprite } from '../src/ui/Icon';

function RenderedStory({ id, theme, mode, children }: { id: string; theme: string; mode: string; children: ReactNode }) {
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.mode = mode;
    document.documentElement.dataset.storyRendered = id;
    return () => {
      if (document.documentElement.dataset.storyRendered === id) delete document.documentElement.dataset.storyRendered;
    };
  }, [id, theme, mode]);
  return children;
}

const preview: Preview = {
  globalTypes: {
    theme: { description: 'Theme', toolbar: { icon: 'paintbrush', items: ['observatory', 'atelier', 'terminal'], dynamicTitle: true } },
    mode: { description: 'Mode', toolbar: { icon: 'mirror', items: ['dark', 'light'], dynamicTitle: true } },
  },
  initialGlobals: { theme: 'observatory', mode: 'dark' },
  decorators: [
    (Story, ctx) => {
      return (
        <RenderedStory id={ctx.id} theme={ctx.globals.theme} mode={ctx.globals.mode}>
          <IconSprite />
          <Story />
        </RenderedStory>
      );
    },
  ],
  parameters: { layout: 'centered', a11y: { test: 'error' } },
};
export default preview;
