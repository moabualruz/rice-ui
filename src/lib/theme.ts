import * as tokens from '../tokens/tokens.stylex';

// The unified design's three themes (docs/design/od/unified/DESIGN.md section 2), observatory default,
// each in dark (default) and light mode. The choice persists in localStorage like the scope does.
export const THEMES = ['observatory', 'atelier', 'terminal'] as const;
export type Theme = (typeof THEMES)[number];
export type Mode = 'dark' | 'light';
export type ThemePref = { theme: Theme; mode: Mode };

const colour = {
  observatory: { dark: tokens.observatoryDark, light: tokens.observatoryLight },
  atelier: { dark: tokens.atelierDark, light: tokens.atelierLight },
  terminal: { dark: tokens.terminalDark, light: tokens.terminalLight },
};
const display = { observatory: tokens.observatoryDisplay, atelier: tokens.atelierDisplay, terminal: tokens.terminalDisplay };

// themeStyles returns the StyleX themes to spread onto the shell root for a theme+mode pair.
export function themeStyles(theme: Theme, mode: Mode) {
  return [colour[theme][mode], display[theme]] as const;
}

const DEFAULT: ThemePref = { theme: 'observatory', mode: 'dark' };

export function loadThemePref(): ThemePref {
  const t = localStorage.getItem('rice.theme');
  const m = localStorage.getItem('rice.mode');
  return {
    theme: (THEMES as readonly string[]).includes(t ?? '') ? (t as Theme) : DEFAULT.theme,
    mode: m === 'light' || m === 'dark' ? m : DEFAULT.mode,
  };
}

export function saveThemePref(p: ThemePref) {
  localStorage.setItem('rice.theme', p.theme);
  localStorage.setItem('rice.mode', p.mode);
}
