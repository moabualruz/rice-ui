import { densityThemes, paletteThemes, scaleTheme } from '@moabualruz/rice-ui-tokens/stylex-themes';
import * as stylex from '@stylexjs/stylex';
import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { ThemeRoot } from './ThemeRoot';

const classes = (el: Element) => new Set((el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean));
const themeClasses = (theme: stylex.CompiledStyles) => (stylex.props(theme).className ?? '').split(/\s+/).filter(Boolean);
const root = () => screen.getByText('inside').parentElement as HTMLElement;

test('the defaults scope the base scale, observatory dark palette and comfortable density, as display: contents', () => {
  render(
    <ThemeRoot>
      <span>inside</span>
    </ThemeRoot>,
  );
  const el = root();
  expect(el).toHaveAttribute('data-rice-theme', 'observatory');
  expect(el).toHaveAttribute('data-rice-mode', 'dark');
  expect(el).toHaveAttribute('data-rice-density', 'comfortable');
  for (const c of [...themeClasses(scaleTheme), ...themeClasses(paletteThemes.observatory.dark), ...themeClasses(densityThemes.comfortable)])
    expect(classes(el).has(c), c).toBe(true);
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

test('a brand theme replaces the rice theme of its group instead of stacking on it', () => {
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
  for (const c of themeClasses(scaleTheme)) expect(classes(el).has(c), c).toBe(true);
});

// Use an independent compiled class so the fixture cannot replace the palette or density group.
const fixture = stylex.create({ scale: { '--dur-fast': '310ms' } });

test('a nested unbranded ThemeRoot resets an ancestor brand scale', () => {
  render(
    <ThemeRoot brand={{ scale: fixture.scale }}>
      <ThemeRoot>
        <span>inside</span>
      </ThemeRoot>
    </ThemeRoot>,
  );
  const inner = root();
  const outer = inner.parentElement as HTMLElement;
  const base = themeClasses(scaleTheme);
  const branded = themeClasses(fixture.scale);
  expect(base.length).toBeGreaterThan(0);
  expect(branded.length).toBeGreaterThan(0);
  for (const c of branded) {
    expect(classes(outer).has(c), c).toBe(true);
    expect(classes(inner).has(c), c).toBe(false);
  }
  for (const c of base) {
    expect(classes(outer).has(c), c).toBe(false);
    expect(classes(inner).has(c), c).toBe(true);
  }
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
