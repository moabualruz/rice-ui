import { densityThemes, paletteThemes, scaleTheme } from '@moabualruz/rice-ui-tokens/stylex-themes';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import type { DensityName, ThemeMode, ThemeName } from '@moabualruz/rice-ui-tokens/values';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

// ThemeRoot re-themes a subtree at runtime with stylex.createTheme: the base scale, a palette, a density and,
// optionally, a product brand (the complete createTheme objects `rice-tokens brand` generates). Every theme object
// sets each variable of its group, so nothing inside falls back to the page theme, and the variable names are the
// themes.css names, so every component (which reads `t`) follows it with no change.
//
// The page itself keeps switching with the data-theme, data-mode, data-density and data-brand attributes on <html>
// (no class, no first-paint flash). Use ThemeRoot for a region that differs from the page: a preview, an embedded
// product surface, a side-by-side comparison, or a theme picked at runtime. It carries data-rice-theme, which the
// forced-colors and reduced-motion rules in themes.css also target, so a themed region cannot escape them.

// Theme is a compiled StyleX theme: what stylex.createTheme returns.
type Theme = stylex.CompiledStyles;

// BrandThemes is the shape `rice-tokens brand` writes in <brand>.brand.stylex.ts.
export type BrandThemes = {
  readonly scale?: Theme;
  readonly palette?: Partial<Record<ThemeName, Partial<Record<ThemeMode, Theme>>>>;
  readonly density?: Partial<Record<DensityName, Theme>>;
};

export type ThemeRootProps = {
  theme?: ThemeName;
  mode?: ThemeMode;
  density?: DensityName;
  brand?: BrandThemes;
  // paint draws the theme's page background, text color and body font on the root (a block); without it the root
  // is display: contents and only scopes the variables.
  paint?: boolean;
  dir?: 'ltr' | 'rtl';
  lang?: string;
  children?: ReactNode;
};

const s = stylex.create({
  scope: { display: 'contents' },
  paint: { display: 'block', backgroundColor: t.bg, color: t.fg, fontFamily: t.fontBody },
});

export function ThemeRoot({ theme = 'observatory', mode = 'dark', density = 'comfortable', brand, paint = false, dir, lang, children }: ThemeRootProps) {
  return (
    <div
      data-rice-theme={theme}
      data-rice-mode={mode}
      data-rice-density={density}
      dir={dir}
      lang={lang}
      // A brand theme replaces the rice theme of its group instead of stacking on it: rice comes precompiled in the
      // web dist and the brand is compiled by the product, so the group class StyleX uses for "last theme wins" may
      // differ between the two builds. Brand themes are complete, so nothing is lost.
      // Reset the scale locally when no brand scale is supplied, even inside a branded ancestor.
      {...stylex.props(
        paint ? s.paint : s.scope,
        brand?.palette?.[theme]?.[mode] ?? paletteThemes[theme][mode],
        brand?.density?.[density] ?? densityThemes[density],
        brand?.scale ?? scaleTheme,
      )}
    >
      {children}
    </div>
  );
}
