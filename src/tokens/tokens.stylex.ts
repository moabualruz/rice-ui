/**
 * Design tokens for rice-observe, authored in StyleX (defineVars).
 *
 * The scale (space, radius, type, elevation, motion, z) was first carried over from the CuraOS
 * design language; the colour themes and display fonts are the unified design system
 * (docs/design/od/unified/tokens.css): observatory (default), atelier and terminal, each dark and
 * light (design ticket 08, ADR-0002 amendment). StyleX requires token definitions to live in a
 * `*.stylex.ts` file so they are statically extractable at build time.
 *
 * DRY: these vars are the single source of truth for color/space/type. Components reference them
 * via stylex.create; no hard-coded hex or px anywhere else.
 */
import * as stylex from '@stylexjs/stylex';

// Cool grey-green neutral ramp (n-0 lightest surface -> n-900 ink).
export const neutral = stylex.defineVars({
  n0: '#fcfdfd',
  n50: '#f6f8f8',
  n100: '#eceff0',
  n200: '#dde2e3',
  n300: '#c4cccd',
  n400: '#9aa5a7',
  n500: '#6e797b',
  n600: '#525c5e',
  n700: '#3c4547',
  n800: '#262d2e',
  n900: '#161b1c',
});

// Primary (cyan/teal) brand ramp.
export const primary = stylex.defineVars({
  p50: '#e8fbff',
  p100: '#c4f1fb',
  p200: '#91e2f3',
  p300: '#4fcbe8',
  p400: '#1fb0d4',
  p500: '#0e90b8',
  p600: '#0d7197',
  p700: '#105a7c',
  p800: '#114863',
  p900: '#0c2f44',
});

// Status ramps (500 = base).
export const status = stylex.defineVars({
  success50: '#e7f8ec',
  success500: '#188a4c',
  success700: '#115a34',
  warning50: '#fdf4e3',
  warning500: '#b3760a',
  warning700: '#774d0d',
  error50: '#fdeceb',
  error500: '#bb3328',
  error700: '#7c211b',
  info50: '#e8f4fb',
  info500: '#1276ad',
  info700: '#0e4e72',
});

export const space = stylex.defineVars({
  s0: '0px',
  s1: '4px',
  s2: '8px',
  s3: '12px',
  s4: '16px',
  s5: '20px',
  s6: '24px',
  s8: '32px',
  s10: '40px',
  s12: '48px',
  s16: '64px',
  s20: '80px',
});

export const radius = stylex.defineVars({
  none: '0px',
  sm: '4px',
  md: '8px',
  lg: '12px',
  xl: '16px',
  full: '9999px',
});

export const font = stylex.defineVars({
  sans: 'Inter,-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica Neue,Arial,sans-serif',
  mono: 'JetBrains Mono,SF Mono,ui-monospace,Menlo,Consolas,monospace',
  display: '"Avenir Next", "Segoe UI Variable Display", "Helvetica Neue", system-ui, sans-serif',
});

// Type scale: size/line-height/weight/tracking per role.
export const text = stylex.defineVars({
  displaySize: '44px',
  displayLine: '1.1',
  h1Size: '32px',
  h1Line: '1.2',
  h2Size: '25px',
  h2Line: '1.25',
  h3Size: '20px',
  h3Line: '1.3',
  h4Size: '16px',
  h4Line: '1.4',
  bodySize: '15px',
  bodyLine: '1.55',
  bodySmSize: '13px',
  captionSize: '12px',
  codeSize: '13px',
  weightRegular: '400',
  weightMedium: '500',
  weightSemibold: '600',
});

export const elevation = stylex.defineVars({
  e0: 'none',
  e1: '0 1px 2px rgba(13,17,18,0.06), 0 1px 1px rgba(13,17,18,0.04)',
  e2: '0 2px 4px rgba(13,17,18,0.06), 0 4px 8px rgba(13,17,18,0.06)',
  e3: '0 6px 12px rgba(13,17,18,0.08), 0 12px 24px rgba(13,17,18,0.08)',
  e4: '0 12px 24px rgba(13,17,18,0.10), 0 24px 48px rgba(13,17,18,0.12)',
});

export const motion = stylex.defineVars({
  easeStandard: 'cubic-bezier(0.2,0,0,1)',
  easeDecelerate: 'cubic-bezier(0,0,0,1)',
  easeAccelerate: 'cubic-bezier(0.3,0,1,1)',
  durationFast: '120ms',
  durationBase: '200ms',
  durationSlow: '320ms',
});

export const z = stylex.defineVars({
  base: '0',
  dropdown: '1000',
  sticky: '1100',
  drawer: '1200',
  modal: '1300',
  toast: '1400',
  command: '1600',
});

// Semantic colour roles, ported verbatim (OKLCH) from docs/design/od/unified/tokens.css by role.
// Defaults are observatory/dark, the design's default. Each theme+mode pair below overrides them.
export const color = stylex.defineVars({
  bg: 'oklch(0.170 0.012 232)',
  bgSubtle: 'oklch(0.250 0.014 232)',
  surface: 'oklch(0.205 0.013 232)',
  fg: 'oklch(0.945 0.008 220)',
  muted: 'oklch(0.790 0.012 225)',
  line: 'oklch(0.300 0.013 232)',
  lineStrong: 'oklch(0.420 0.015 232)',
  accent: 'oklch(0.815 0.125 205)',
  accentFg: 'oklch(0.845 0.115 205)',
  onAccent: 'oklch(0.185 0.030 215)',
  focusRing: 'oklch(0.845 0.115 205)',
  success: 'oklch(0.790 0.150 155)',
  warn: 'oklch(0.830 0.140 82)',
  danger: 'oklch(0.720 0.170 25)',
  info: 'oklch(0.760 0.120 252)',
});

export const observatoryDark = stylex.createTheme(color, {
  bg: 'oklch(0.170 0.012 232)',
  bgSubtle: 'oklch(0.250 0.014 232)',
  surface: 'oklch(0.205 0.013 232)',
  fg: 'oklch(0.945 0.008 220)',
  muted: 'oklch(0.790 0.012 225)',
  line: 'oklch(0.300 0.013 232)',
  lineStrong: 'oklch(0.420 0.015 232)',
  accent: 'oklch(0.815 0.125 205)',
  accentFg: 'oklch(0.845 0.115 205)',
  onAccent: 'oklch(0.185 0.030 215)',
  focusRing: 'oklch(0.845 0.115 205)',
  success: 'oklch(0.790 0.150 155)',
  warn: 'oklch(0.830 0.140 82)',
  danger: 'oklch(0.720 0.170 25)',
  info: 'oklch(0.760 0.120 252)',
});

export const observatoryLight = stylex.createTheme(color, {
  bg: 'oklch(0.972 0.005 220)',
  bgSubtle: 'oklch(0.950 0.007 220)',
  surface: 'oklch(0.992 0.003 220)',
  fg: 'oklch(0.225 0.018 232)',
  muted: 'oklch(0.420 0.018 232)',
  line: 'oklch(0.890 0.009 222)',
  lineStrong: 'oklch(0.780 0.012 225)',
  accent: 'oklch(0.560 0.105 212)',
  accentFg: 'oklch(0.500 0.100 214)',
  onAccent: 'oklch(0.985 0.005 210)',
  focusRing: 'oklch(0.500 0.110 214)',
  success: 'oklch(0.500 0.130 155)',
  warn: 'oklch(0.560 0.120 70)',
  danger: 'oklch(0.530 0.190 27)',
  info: 'oklch(0.500 0.140 256)',
});

export const atelierDark = stylex.createTheme(color, {
  bg: 'oklch(0.180 0.010 55)',
  bgSubtle: 'oklch(0.260 0.012 55)',
  surface: 'oklch(0.215 0.011 55)',
  fg: 'oklch(0.945 0.010 75)',
  muted: 'oklch(0.790 0.014 70)',
  line: 'oklch(0.310 0.012 55)',
  lineStrong: 'oklch(0.430 0.014 55)',
  accent: 'oklch(0.760 0.125 48)',
  accentFg: 'oklch(0.800 0.115 52)',
  onAccent: 'oklch(0.200 0.030 45)',
  focusRing: 'oklch(0.800 0.115 52)',
  success: 'oklch(0.780 0.130 150)',
  warn: 'oklch(0.840 0.140 88)',
  danger: 'oklch(0.710 0.170 25)',
  info: 'oklch(0.760 0.100 245)',
});

export const atelierLight = stylex.createTheme(color, {
  bg: 'oklch(0.970 0.006 75)',
  bgSubtle: 'oklch(0.945 0.009 72)',
  surface: 'oklch(0.990 0.004 75)',
  fg: 'oklch(0.235 0.018 50)',
  muted: 'oklch(0.430 0.020 52)',
  line: 'oklch(0.885 0.012 68)',
  lineStrong: 'oklch(0.775 0.015 62)',
  accent: 'oklch(0.560 0.140 42)',
  accentFg: 'oklch(0.510 0.135 40)',
  onAccent: 'oklch(0.985 0.006 70)',
  focusRing: 'oklch(0.510 0.135 40)',
  success: 'oklch(0.500 0.120 150)',
  warn: 'oklch(0.560 0.120 72)',
  danger: 'oklch(0.530 0.180 27)',
  info: 'oklch(0.500 0.120 250)',
});

export const terminalDark = stylex.createTheme(color, {
  bg: 'oklch(0.140 0.010 150)',
  bgSubtle: 'oklch(0.220 0.016 150)',
  surface: 'oklch(0.170 0.012 150)',
  fg: 'oklch(0.950 0.035 145)',
  muted: 'oklch(0.840 0.060 145)',
  line: 'oklch(0.320 0.030 150)',
  lineStrong: 'oklch(0.480 0.050 150)',
  accent: 'oklch(0.880 0.190 138)',
  accentFg: 'oklch(0.900 0.180 138)',
  onAccent: 'oklch(0.160 0.030 150)',
  focusRing: 'oklch(0.900 0.180 138)',
  success: 'oklch(0.820 0.150 170)',
  warn: 'oklch(0.860 0.150 85)',
  danger: 'oklch(0.730 0.190 25)',
  info: 'oklch(0.790 0.120 225)',
});

export const terminalLight = stylex.createTheme(color, {
  bg: 'oklch(0.975 0.010 140)',
  bgSubtle: 'oklch(0.945 0.016 140)',
  surface: 'oklch(0.993 0.005 140)',
  fg: 'oklch(0.180 0.030 150)',
  muted: 'oklch(0.360 0.040 150)',
  line: 'oklch(0.830 0.030 145)',
  lineStrong: 'oklch(0.650 0.050 148)',
  accent: 'oklch(0.470 0.140 145)',
  accentFg: 'oklch(0.440 0.130 145)',
  onAccent: 'oklch(0.985 0.010 140)',
  focusRing: 'oklch(0.440 0.130 145)',
  success: 'oklch(0.460 0.110 170)',
  warn: 'oklch(0.540 0.120 70)',
  danger: 'oklch(0.520 0.200 27)',
  info: 'oklch(0.470 0.130 250)',
});

export const observatoryDisplay = stylex.createTheme(font, { display: '"Avenir Next", "Segoe UI Variable Display", "Helvetica Neue", system-ui, sans-serif' });

export const atelierDisplay = stylex.createTheme(font, { display: '"Iowan Old Style", Charter, "Palatino Linotype", Palatino, Georgia, serif' });

export const terminalDisplay = stylex.createTheme(font, { display: 'ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace' });
