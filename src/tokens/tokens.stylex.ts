/**
 * Design tokens for rice-observe, authored in StyleX (defineVars).
 *
 * The design language (scale + values) is imported from the CuraOS ui-kit design system and
 * re-expressed here in StyleX. StyleX requires token definitions to live in a `*.stylex.ts` file
 * so they are statically extractable at build time. See docs/adr/0002-frontend-stylex.md.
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

// Semantic aliases for the light theme. createTheme() overrides these for dark (see below).
export const color = stylex.defineVars({
  bg: '#f6f8f8',
  bgSubtle: '#eceff0',
  surface: '#fcfdfd',
  fg: '#161b1c',
  muted: '#525c5e',
  line: '#dde2e3',
  lineStrong: '#c4cccd',
  accent: '#0d7197', // primary-600
  accentFg: '#105a7c', // primary-700
  focusRing: '#0e90b8', // primary-500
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

// Dark theme: override the semantic aliases only. Neutral/primary ramps stay fixed; semantics flip.
// ponytail: dark ramp derived by inverting the neutral scale; reconcile against the curaos dark
// tokens if a pixel-exact match is later required.
export const darkTheme = stylex.createTheme(color, {
  bg: '#161b1c',
  bgSubtle: '#1d2324',
  surface: '#262d2e',
  fg: '#f6f8f8',
  muted: '#9aa5a7',
  line: '#3c4547',
  lineStrong: '#525c5e',
  accent: '#1fb0d4', // primary-400 reads better on dark
  accentFg: '#4fcbe8', // primary-300
  focusRing: '#4fcbe8',
});
