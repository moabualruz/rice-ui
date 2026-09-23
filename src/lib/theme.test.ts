import { afterEach, expect, test } from 'vitest';

import { THEMES, applyTheme, loadThemePref } from './theme';

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.mode;
});

test('three themes, observatory first (the default)', () => {
  expect(THEMES).toEqual(['observatory', 'atelier', 'terminal']);
});

test('applying a theme sets it on <html>, where the colour roles key off it', () => {
  applyTheme({ theme: 'atelier', mode: 'light' });
  expect(document.documentElement.dataset.theme).toBe('atelier');
  expect(document.documentElement.dataset.mode).toBe('light');
});

test('preference defaults to observatory/dark and survives a reload', () => {
  expect(loadThemePref()).toEqual({ theme: 'observatory', mode: 'dark' });
  applyTheme({ theme: 'terminal', mode: 'light' });
  expect(loadThemePref()).toEqual({ theme: 'terminal', mode: 'light' });
});

test('a corrupted stored value falls back to the default instead of breaking the shell', () => {
  localStorage.setItem('rice.theme', 'neon');
  localStorage.setItem('rice.mode', 'sepia');
  expect(loadThemePref()).toEqual({ theme: 'observatory', mode: 'dark' });
});
