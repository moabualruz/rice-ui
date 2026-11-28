import { densityThemes, paletteThemes } from '@moabualruz/rice-ui-tokens/stylex-themes';
import * as stylex from '@stylexjs/stylex';
import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { ThemeRoot } from './ThemeRoot';

const classes = (el: Element) => new Set((el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean));
const themeClasses = (theme: stylex.CompiledStyles) => (stylex.props(theme).className ?? '').split(/\s+/).filter(Boolean);
const root = () => screen.getByText('inside').parentElement as HTMLElement;

test('the defaults scope the observatory dark palette and the comfortable density, as display: contents', () => {
  render(
    <ThemeRoot>
      <span>inside</span>
    </ThemeRoot>,
  );
  const el = root();
  expect(el).toHaveAttribute('data-rice-theme', 'observatory');
  expect(el).toHaveAttribute('data-rice-mode', 'dark');
  expect(el).toHaveAttribute('data-rice-density', 'comfortable');
  for (const c of [...themeClasses(paletteThemes.observatory.dark), ...themeClasses(densityThemes.comfortable)]) expect(classes(el).has(c), c).toBe(true);
});

test('theme, mode, density, direction and language switch at runtime', () => {
  const { rerender } = render(
    <ThemeRoot theme="atelier" mode="light" density="compact" dir="rtl" lang="ar" paint>
      <span>inside</span>
    </ThemeRoot>,
  );
  const el = root();
  expect(el).toHaveAttribute('dir', 'rtl');
  expect(el).toHaveAttribute('lang', 'ar');
  for (const c of [...themeClasses(paletteThemes.atelier.light), ...themeClasses(densityThemes.compact)]) expect(classes(el).has(c), c).toBe(true);
  rerender(
    <ThemeRoot theme="terminal" mode="dark">
      <span>inside</span>
    </ThemeRoot>,
  );
  expect(root()).toHaveAttribute('data-rice-theme', 'terminal');
  for (const c of themeClasses(paletteThemes.terminal.dark)) expect(classes(root()).has(c), c).toBe(true);
  for (const c of themeClasses(paletteThemes.atelier.light).filter((x) => !themeClasses(paletteThemes.terminal.dark).includes(x))) expect(classes(root()).has(c), c).toBe(false);
});

test('a brand theme of the same group replaces the rice theme (the last theme of a group wins)', () => {
  // A brand object as rice-tokens brand writes it; here the brand reuses rice themes so the test needs no fixture.
  const brand = { palette: { observatory: { dark: paletteThemes.terminal.light } }, density: { comfortable: densityThemes.compact }, scale: undefined };
  render(
    <ThemeRoot brand={brand}>
      <span>inside</span>
    </ThemeRoot>,
  );
  const el = root();
  const own = (theme: stylex.CompiledStyles, other: stylex.CompiledStyles) => themeClasses(theme).filter((c) => !themeClasses(other).includes(c));
  for (const c of own(paletteThemes.terminal.light, paletteThemes.observatory.dark)) expect(classes(el).has(c), c).toBe(true);
  for (const c of own(paletteThemes.observatory.dark, paletteThemes.terminal.light)) expect(classes(el).has(c), c).toBe(false);
  for (const c of own(densityThemes.compact, densityThemes.comfortable)) expect(classes(el).has(c), c).toBe(true);
});

test('axe finds no violations in a painted, nested theme root', async () => {
  render(
    <ThemeRoot paint>
      <ThemeRoot mode="light" paint>
        <button type="button">Save</button>
      </ThemeRoot>
    </ThemeRoot>,
  );
  expect(await a11yViolations()).toEqual([]);
});
