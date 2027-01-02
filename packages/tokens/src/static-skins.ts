// SPDX-License-Identifier: Apache-2.0
// Modified from CuraOS curaos-docs-site@795da6c3 (src/design-tokens.ts, blob 73198427,
// src/theme/emit.ts) and curaos-website@3b5a482f (src/design-tokens.ts, blob d4f7c9df).
// https://www.apache.org/licenses/LICENSE-2.0
// Extracted token data only, normalized roles and split explicit modes. No assets or page rules.
// fg-subtle keeps the upstream hue and chroma but not its lightness: both sites set small text in it, and the upstream
// stops are below 4.5:1 on at least one of their own surfaces.
import { scales } from './values.ts';

export const staticDefaults = { docs: 'aurora', marketing: 'atlas' } as const;
export type StaticSkin = 'aurora' | 'docs-aqua' | 'atlas' | 'graphite';
export type StaticMode = 'light' | 'dark';

const docs = {
  aurora: {
    accent: ['0.40 0.15 264', '0.70 0.14 264'],
    'accent-hover': ['0.35 0.16 264', '0.78 0.11 264'],
    'accent-quiet': ['0.96 0.02 264', '0.25 0.05 264'],
    'accent-fg': ['0.35 0.15 264', '0.82 0.09 264'],
    'on-accent': ['0.99 0.005 264', '0.16 0.03 264'],
    'overlay-hue': ['0.72 0.16 80', '0.78 0.14 85'],
    'overlay-quiet': ['0.96 0.03 80', '0.25 0.04 85'],
    bg: ['0.985 0.004 264', '0.165 0.012 264'],
    'bg-elev': ['0.965 0.006 264', '0.205 0.014 264'],
    surface: ['1 0 0', '0.215 0.015 264'],
    'surface-raised': ['1 0 0', '0.255 0.018 264'],
    fg: ['0.24 0.02 264', '0.94 0.006 264'],
    'fg-muted': ['0.46 0.02 264', '0.72 0.012 264'],
    'fg-subtle': ['0.53 0.018 264', '0.64 0.012 264'],
    border: ['0.91 0.008 264', '0.30 0.016 264'],
    'border-strong': ['0.84 0.012 264', '0.38 0.02 264'],
    ring: ['0.40 0.15 264', '0.70 0.14 264'],
  },
  'docs-aqua': {
    accent: ['0.55 0.10 220', '0.74 0.11 220'],
    'accent-hover': ['0.47 0.10 222', '0.82 0.10 218'],
    'accent-quiet': ['0.96 0.03 215', '0.28 0.06 222'],
    'accent-fg': ['0.47 0.10 222', '0.84 0.09 216'],
    'on-accent': ['0.99 0.005 220', '0.17 0.02 222'],
    'overlay-hue': ['0.62 0.12 60', '0.78 0.12 70'],
    'overlay-quiet': ['0.96 0.03 70', '0.27 0.04 60'],
    bg: ['0.985 0.004 220', '0.165 0.012 220'],
    'bg-elev': ['0.965 0.006 220', '0.205 0.014 220'],
    surface: ['1 0 0', '0.215 0.015 220'],
    'surface-raised': ['1 0 0', '0.255 0.018 220'],
    fg: ['0.24 0.018 220', '0.94 0.006 220'],
    'fg-muted': ['0.46 0.018 220', '0.72 0.012 220'],
    'fg-subtle': ['0.53 0.016 220', '0.67 0.012 220'],
    border: ['0.91 0.008 220', '0.30 0.016 220'],
    'border-strong': ['0.84 0.012 220', '0.38 0.02 220'],
    ring: ['0.60 0.11 220', '0.74 0.11 220'],
  },
} as const;

const hsl = (h: number, s: number, l: number) => `hsl(${h} ${s}% ${l}%)`;
const marketing = {
  atlas: {
    light: [hsl(239, 92, 97), hsl(239, 78, 34), hsl(239, 74, 24), hsl(43, 92, 95), hsl(43, 82, 48), hsl(43, 80, 40)],
    dark: [hsl(239, 46, 16), hsl(239, 92, 66), hsl(239, 96, 78), hsl(43, 46, 16), hsl(43, 92, 60), hsl(43, 96, 72)],
    hue: 239,
    sat: 12,
    subtle: { light: 46, dark: 61 },
    mesh: [239, 43, 210],
    motion: 1,
    actionMode: 'dark',
    actionStop: hsl(239, 92, 75),
  },
  graphite: {
    light: [hsl(80, 70, 95), hsl(96, 64, 36), hsl(100, 70, 28), hsl(40, 36, 94), hsl(36, 16, 40), hsl(34, 18, 30)],
    dark: [hsl(96, 30, 14), hsl(86, 84, 62), hsl(82, 90, 70), hsl(40, 12, 16), hsl(40, 14, 70), hsl(42, 18, 80)],
    hue: 50,
    sat: 6,
    subtle: { light: 41, dark: 59 },
    mesh: [96, 40, 70],
    motion: 0.6,
    actionMode: 'light',
    actionStop: hsl(96, 64, 29),
  },
} as const;

const stops = { 0: 99, 50: 97, 100: 94.5, 200: 90, 300: 82, 400: 64, 500: 48, 600: 38, 700: 28, 800: 18, 900: 12, 950: 8 };
const spacing = Object.fromEntries(
  Object.entries(scales)
    .filter(([key]) => /^sp\d+$/.test(key))
    .map(([key, value]) => [key, `${value}px`]),
);

export function staticTokens(skin: StaticSkin, mode: StaticMode): Record<string, string> {
  const dark = mode === 'dark';
  const shared = { ...spacing, 'radius-sm': '6px', 'radius-md': '10px', ease: 'cubic-bezier(0.22, 0.61, 0.36, 1)' };
  if (skin === 'aurora' || skin === 'docs-aqua') {
    const colors = Object.entries(docs[skin]).map(([key, pair]) => [key, `oklch(${pair[dark ? 1 : 0]})`]);
    return {
      ...shared,
      ...Object.fromEntries(colors),
      positive: dark ? 'oklch(0.74 0.14 158)' : 'oklch(0.55 0.13 155)',
      'ts-ratio': '1.25',
      'ts-display': 'clamp(2.6rem, 1.6rem + 4.2vw, 4rem)',
      'ts-h1': 'clamp(2rem, 1.5rem + 2vw, 2.75rem)',
      'ts-h2': 'clamp(1.55rem, 1.25rem + 1.3vw, 2.1rem)',
      'ts-h3': 'clamp(1.25rem, 1.1rem + 0.6vw, 1.5rem)',
      'ts-lead': 'clamp(1.08rem, 1rem + 0.5vw, 1.3rem)',
      'ts-body': '1rem',
      'ts-small': '0.875rem',
      'ts-mono': '0.92rem',
      'radius-lg': '16px',
      'radius-xl': '24px',
      'shadow-card': dark ? '0 1px 2px rgba(0 0 0 / .4), 0 6px 16px rgba(0 0 0 / .35)' : '0 1px 2px rgba(42 36 64 / .06), 0 4px 12px rgba(42 36 64 / .05)',
      'shadow-raised': dark ? '0 6px 14px rgba(0 0 0 / .5), 0 22px 48px rgba(0 0 0 / .5)' : '0 4px 10px rgba(42 36 64 / .08), 0 18px 38px rgba(42 36 64 / .10)',
      'motion-fast': '120ms',
      'motion-base': '220ms',
      'motion-slow': '420ms',
    };
  }
  const variant = marketing[skin];
  const { hue, sat, mesh, motion } = variant;
  const [quiet, accent, hover, signalQuiet, signal, signalDeep] = variant[mode];
  const n = (step: keyof typeof stops) => hsl(hue, sat, stops[step]);
  return {
    ...shared,
    ...Object.fromEntries(Object.entries(stops).map(([step, value]) => [`neutral-${step}`, hsl(hue, sat, value)])),
    bg: n(dark ? 950 : 50),
    'bg-elev': n(dark ? 900 : 100),
    surface: n(dark ? 900 : 0),
    'surface-raised': n(dark ? 800 : 0),
    fg: n(dark ? 50 : 900),
    'fg-muted': n(dark ? 400 : 600),
    'fg-subtle': hsl(hue, sat, variant.subtle[mode]),
    border: n(dark ? 800 : 200),
    'border-strong': n(dark ? 700 : 300),
    accent,
    'action-stop': mode === variant.actionMode ? variant.actionStop : accent,
    'accent-hover': hover,
    'accent-fg': hover,
    'accent-quiet': quiet,
    'on-accent': n(dark ? 950 : 0),
    'overlay-hue': signal,
    'overlay-deep': signalDeep,
    'overlay-quiet': signalQuiet,
    ring: accent,
    'mesh-a': `hsl(${mesh[0]} 80% 60% / .55)`,
    'mesh-b': `hsl(${mesh[1]} 82% 58% / .42)`,
    'mesh-c': `hsl(${mesh[2]} 76% 62% / .40)`,
    'ts-display': 'clamp(2.7rem,1.5rem + 5.2vw,5rem)',
    'ts-section': 'clamp(1.85rem,1.3rem + 2vw,2.7rem)',
    'ts-lead': 'clamp(1.1rem,1rem + .55vw,1.4rem)',
    'ts-eyebrow': '.74rem',
    'ts-body': '16px',
    gap: 'clamp(1rem, 2vw, 1.6rem)',
    'section-y': 'clamp(4rem, 8.5vw, 7.5rem)',
    radius: '14px',
    'radius-lg': '20px',
    'shadow-card': dark ? '0 1px 0 hsl(0 0% 0% / .5),0 8px 24px -10px hsl(0 0% 0% / .7)' : `0 1px 2px hsl(${hue} 30% 20% / .08),0 6px 16px -8px hsl(${hue} 30% 20% / .12)`,
    'shadow-raised': dark
      ? '0 6px 16px hsl(0 0% 0% / .55),0 28px 64px -20px hsl(0 0% 0% / .8)'
      : `0 4px 12px hsl(${hue} 30% 20% / .10),0 18px 48px -16px hsl(${hue} 40% 24% / .22)`,
    'dur-reveal': `${Math.round(680 * motion)}ms`,
    'dur-hover': `${Math.round(160 * motion)}ms`,
  };
}
