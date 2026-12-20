import type { Preview } from '@storybook/react-vite';
import { type ReactNode, useLayoutEffect } from 'react';
import '@moabualruz/rice-ui-tokens/themes.css';
// The editor stories use the built web package. The catalog has one style sheet, so its styles load here, for every story.
import '@moabualruz/rice-ui-web/stylex.css';
import { ThemeRoot } from '../src/theme/ThemeRoot';
import { IconSprite } from '../src/ui/Icon';
// The example brand is the AirFVR overlay test fixture (packages/tokens/fixtures/brands), generated with
// `npm run gen:story-brand`; it shows a real product brand on every story and is never a default.
import { airfvrBrand } from './brands/airfvr.brand.stylex';

type Globals = { theme: string; mode: string; density: string; direction: string };

// The page theme switches with the attributes on <html> (as products do); the e2e catalog waits for them.
function RenderedStory({ id, globals, children }: { id: string; globals: Globals; children: ReactNode }) {
  useLayoutEffect(() => {
    const html = document.documentElement;
    html.dataset.theme = globals.theme;
    html.dataset.mode = globals.mode;
    html.dataset.density = globals.density;
    html.dir = globals.direction;
    html.dataset.storyRendered = id;
    return () => {
      if (html.dataset.storyRendered === id) delete html.dataset.storyRendered;
    };
  }, [id, globals.theme, globals.mode, globals.density, globals.direction]);
  return children;
}

const brands = { rice: undefined, 'example-airfvr': airfvrBrand };
const brandTitles: Record<keyof typeof brands, string> = { rice: 'rice (no brand)', 'example-airfvr': 'Example brand (AirFVR test fixture)' };

const preview: Preview = {
  globalTypes: {
    theme: { description: 'Theme', toolbar: { icon: 'paintbrush', items: ['observatory', 'atelier', 'terminal'], dynamicTitle: true } },
    mode: { description: 'Mode', toolbar: { icon: 'mirror', items: ['dark', 'light'], dynamicTitle: true } },
    density: { description: 'Density', toolbar: { icon: 'component', items: ['comfortable', 'compact'], dynamicTitle: true } },
    direction: { description: 'Direction', toolbar: { icon: 'transfer', items: ['ltr', 'rtl'], dynamicTitle: true } },
    brand: {
      description: 'Brand overlay (stylex.createTheme through ThemeRoot)',
      toolbar: { icon: 'star', items: (Object.keys(brands) as (keyof typeof brands)[]).map((value) => ({ value, title: brandTitles[value] })), dynamicTitle: true },
    },
  },
  initialGlobals: { theme: 'observatory', mode: 'dark', density: 'comfortable', direction: 'ltr', brand: 'rice' },
  decorators: [
    (Story, ctx) => {
      const globals = ctx.globals as Globals & { brand: keyof typeof brands };
      const brand = brands[globals.brand];
      const story = (
        <>
          <IconSprite />
          <Story />
        </>
      );
      return (
        <RenderedStory id={ctx.id} globals={globals}>
          {brand ? (
            <ThemeRoot theme={globals.theme as never} mode={globals.mode as never} density={globals.density as never} brand={brand} paint>
              {story}
            </ThemeRoot>
          ) : (
            story
          )}
        </RenderedStory>
      );
    },
  ],
  parameters: { layout: 'centered', a11y: { test: 'error' } },
};
export default preview;
