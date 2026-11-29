import { type IconGlyph, iconTones, kitGlyphs, registerIcons } from '@moabualruz/rice-ui-core/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import multicolor from '../../../core/test/fixtures/multicolor-icons.json';
import { I18nProvider } from '../i18n';
import { Icon } from './Icon';

// A product registers its own design-file set once at start-up (docs/icons.md); the fixture stands in for one.
registerIcons(multicolor.glyphs as unknown as Record<string, IconGlyph>);
declare module '@moabualruz/rice-ui-core/icons' {
  interface IconRegistry {
    'fixture-badge': true;
    'fixture-flag': true;
  }
}

const meta = { title: 'Kit/Icon', component: Icon, args: { name: 'i-check' } } satisfies Meta<typeof Icon>;
export default meta;
type Story = StoryObj<typeof meta>;

const row = { display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' } as const;
const logical = ['back', 'previous', 'next', 'disclosure', 'forward'] as const;

export const Default: Story = {};
export const Sizes: Story = {
  render: () => (
    <div style={row}>
      {[10, 13, 16, 18, 24, 28].map((size) => (
        <Icon key={size} name="i-check" size={size} />
      ))}
    </div>
  ),
};
export const Tones: Story = {
  render: () => (
    <div style={row}>
      {iconTones.map((tone) => (
        <Icon key={tone} name="alert" size={24} tone={tone} />
      ))}
    </div>
  ),
};
export const Gallery: Story = {
  render: () => (
    <div style={row}>
      {(Object.keys(kitGlyphs) as (keyof typeof kitGlyphs)[]).map((name) => (
        <Icon key={name} name={name} size={24} />
      ))}
    </div>
  ),
};
// Logical names mirror in right-to-left: back and previous point to the reading start, next, disclosure and forward to its end.
export const ArabicRtl: Story = {
  render: () => (
    <I18nProvider locale="ar">
      <div style={row}>
        {logical.map((name) => (
          <Icon key={name} name={name} size={24} />
        ))}
      </div>
    </I18nProvider>
  ),
};
// A multi-color product set (fixed colors, gradients, a clip) as it renders, and repainted by a tone.
export const ProductSet: Story = {
  render: () => (
    <div style={row}>
      <Icon name="fixture-badge" size={32} />
      <Icon name="fixture-flag" size={32} />
      <Icon name="fixture-badge" size={32} tone="muted" />
    </div>
  ),
};
