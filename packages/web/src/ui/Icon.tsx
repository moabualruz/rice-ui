import type { IconProps } from '@moabualruz/rice-ui-core/contracts';
import { useI18n } from '@moabualruz/rice-ui-core/i18n';
import { type IconGlyph as Glyph, type IconTone, iconSize, kitGlyphs, mirrorTransform, pathPaint, resolveIcon } from '@moabualruz/rice-ui-core/icons';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

// Icon draws one glyph of the typed registry (@moabualruz/rice-ui-core/icons, docs/icons.md) as inline SVG. The same
// names draw the same glyphs on native. It is decoration (aria-hidden): the control or text beside it names it.
// Logical names (back, previous, next, disclosure, forward) mirror in right-to-left: inside an I18nProvider its direction
// decides, otherwise the document `dir`.
//
// The SVG sprite stays for products that drew their own symbols: IconSprite renders the kit glyphs and the product's
// `symbols` as <symbol> elements, and a name that is in no registry is drawn from the sprite with <use>.

export type IconSymbols = Record<string, { viewBox: string; body: ReactNode }>;

// Icon takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { IconProps } from '@moabualruz/rice-ui-core/contracts';

const s = stylex.create({ icon: { flexShrink: 0 } });
const tones = stylex.create({
  current: {},
  fg: { color: t.fg },
  muted: { color: t.fg3 },
  accent: { color: t.accent },
  success: { color: t.success },
  warn: { color: t.warn },
  danger: { color: t.danger },
  info: { color: t.info },
}) satisfies Record<IconTone, unknown>;

function documentDirection() {
  return typeof document !== 'undefined' && document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr';
}

function GlyphPaths({ glyph }: { glyph: Glyph }) {
  return (
    <>
      {glyph.paths.map((path, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a glyph's paths are a fixed list that never reorders.
        <path key={index} d={path.d} {...pathPaint(glyph, path, 'currentColor')} />
      ))}
    </>
  );
}

/**
 * IconGlyph is the kit-internal renderer: it takes any string (a kit, registered or sprite name) and a StyleX override, so
 * the kit's own components (Badge, Empty, the rail) keep their string names. Products use Icon.
 */
export function IconGlyph({ name, size, tone = 'current', testID, xstyle }: { name: string; size?: number; tone?: IconTone; testID?: string; xstyle?: stylex.StyleXStyles }) {
  const direction = useI18n().direction ?? documentDirection();
  const px = iconSize(size);
  const resolved = resolveIcon(name, direction);
  const props = { width: px, height: px, focusable: false, 'data-icon': name, 'data-testid': testID, ...stylex.props(s.icon, tones[tone], xstyle) } as const;
  if (!resolved) {
    return (
      <svg aria-hidden="true" {...props}>
        <use href={`#${name}`} />
      </svg>
    );
  }
  const { glyph, mirrored } = resolved;
  return (
    <svg aria-hidden="true" {...props} viewBox={glyph.viewBox.join(' ')} data-mirrored={mirrored || undefined}>
      {mirrored ? (
        <g transform={mirrorTransform(glyph)}>
          <GlyphPaths glyph={glyph} />
        </g>
      ) : (
        <GlyphPaths glyph={glyph} />
      )}
    </svg>
  );
}

export function Icon({ name, size, tone, testID }: IconProps) {
  return <IconGlyph name={name} size={size} tone={tone} testID={testID} />;
}

// The sprite: every kit glyph once, hidden, plus (or overriding) a product's own symbols, for markup that draws with
// <use href="#name">.
export function IconSprite({ symbols }: { symbols?: IconSymbols }) {
  const kit: IconSymbols = Object.fromEntries(Object.entries(kitGlyphs).map(([id, glyph]) => [id, { viewBox: glyph.viewBox.join(' '), body: <GlyphPaths glyph={glyph} /> }]));
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      {Object.entries({ ...kit, ...symbols }).map(([id, { viewBox, body }]) => (
        <symbol key={id} id={id} viewBox={viewBox}>
          {body}
        </symbol>
      ))}
    </svg>
  );
}
