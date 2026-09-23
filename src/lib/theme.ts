// The unified design's three themes (docs/design/od/unified/DESIGN.md section 2), observatory default,
// each in dark (default) and light mode. The choice lives on <html> as data-theme and data-mode, where
// themes.css keys every colour role: index.html's inline script restores it before first paint (no
// flash), and applyTheme keeps it there and in localStorage when the user changes it.
export const THEMES = ['observatory', 'atelier', 'terminal'] as const;
export type Theme = (typeof THEMES)[number];
export type Mode = 'dark' | 'light';
export type ThemePref = { theme: Theme; mode: Mode };

const DEFAULT: ThemePref = { theme: 'observatory', mode: 'dark' };

export function loadThemePref(): ThemePref {
  const t = localStorage.getItem('rice.theme');
  const m = localStorage.getItem('rice.mode');
  return {
    theme: (THEMES as readonly string[]).includes(t ?? '') ? (t as Theme) : DEFAULT.theme,
    mode: m === 'light' || m === 'dark' ? m : DEFAULT.mode,
  };
}

// applyTheme puts the preference on <html> (the colour roles and color-scheme follow it) and saves it.
export function applyTheme(p: ThemePref) {
  const root = document.documentElement;
  root.dataset.theme = p.theme;
  root.dataset.mode = p.mode;
  localStorage.setItem('rice.theme', p.theme);
  localStorage.setItem('rice.mode', p.mode);
}
