import { afterEach, expect, test } from 'vitest';

import { THEMES, loadThemePref, saveThemePref, themeStyles } from './theme';
import * as tokens from '../tokens/tokens.stylex';

afterEach(() => localStorage.clear());

test('three themes, observatory first (the default)', () => {
  expect(THEMES).toEqual(['observatory', 'atelier', 'terminal']);
});

test('each theme+mode resolves to its own colour theme and the theme display face', () => {
  expect(themeStyles('observatory', 'dark')).toEqual([tokens.observatoryDark, tokens.observatoryDisplay]);
  expect(themeStyles('atelier', 'light')).toEqual([tokens.atelierLight, tokens.atelierDisplay]);
  expect(themeStyles('terminal', 'dark')).toEqual([tokens.terminalDark, tokens.terminalDisplay]);
});

test('preference defaults to observatory/dark and survives a reload', () => {
  expect(loadThemePref()).toEqual({ theme: 'observatory', mode: 'dark' });
  saveThemePref({ theme: 'terminal', mode: 'light' });
  expect(loadThemePref()).toEqual({ theme: 'terminal', mode: 'light' });
});

test('a corrupted stored value falls back to the default instead of breaking the shell', () => {
  localStorage.setItem('rice.theme', 'neon');
  localStorage.setItem('rice.mode', 'sepia');
  expect(loadThemePref()).toEqual({ theme: 'observatory', mode: 'dark' });
});
