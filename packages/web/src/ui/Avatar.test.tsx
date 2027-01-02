import type { AvatarProps, IllustrationProps } from '@moabualruz/rice-ui-core/contracts';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { expect, expectTypeOf, test } from 'vitest';

import { I18nProvider } from '../i18n/I18nProvider';
import { a11yViolations } from '../test/axe';
import { Avatar } from './Avatar';
import { Illustration } from './Illustration';

const tokenStyles = stylex.create({
  root: { backgroundColor: t.avatarBg, borderWidth: t.avatarBorderWidth, borderColor: t.borderStrong, color: t.fg },
  initials: { fontFamily: t.avatarFont, fontWeight: t.avatarFw },
  icon: { color: t.fg },
});
const replacedStyles = stylex.create({
  root: { backgroundColor: t.surface2, borderWidth: '1px' },
  initials: { fontWeight: t.fwEmph },
});
const classSet = (element: Element) => new Set((element.getAttribute('class') ?? '').split(/\s+/).filter(Boolean));
const styleClasses = (style: stylex.StyleXStyles) => (stylex.props(style).className ?? '').split(/\s+/).filter(Boolean);

test('Avatar and Illustration take exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof Avatar>>().toEqualTypeOf<AvatarProps>();
  expectTypeOf<ComponentProps<typeof Illustration>>().toEqualTypeOf<IllustrationProps>();
});

test('a labelled avatar is a named image with initials; an unlabelled one is hidden decoration', async () => {
  const { container } = render(
    <>
      <Avatar name="Ada Lovelace" label="Ada Lovelace" testID="named" />
      <Avatar name="Ada Lovelace" label={null} testID="decor" />
    </>,
  );
  expect(screen.getByRole('img', { name: 'Ada Lovelace' })).toHaveTextContent('AL');
  expect(screen.getByTestId('decor')).toHaveAttribute('aria-hidden', 'true');
  expect(await a11yViolations(container)).toEqual([]);
});

test('inside an Arabic provider the initials stay two letters; a name without letters shows the person glyph', () => {
  render(
    <I18nProvider locale="ar">
      <Avatar name="محمد علي" label="محمد علي" testID="ar" />
      <Avatar name="42" size={-1} testID="none" />
    </I18nProvider>,
  );
  expect(screen.getByTestId('ar-initials')).toHaveTextContent('م\u200cع');
  expect(screen.getByTestId('ar').closest('[dir]')).toHaveAttribute('dir', 'rtl');
  expect(screen.queryByTestId('none-initials')).toBeNull();
  expect(screen.getByTestId('none').querySelector('svg[data-icon="profile"]')).toHaveAttribute('width', '20');
});

test('Illustration draws the product drawing hidden, at its own size or the given one', () => {
  const drawing = { size: [120, 80], viewBox: [0, 0, 120, 80], shapes: [{ d: 'M0 0h120v80H0Z', fill: 'none', stroke: 'currentColor', strokeWidth: 2 }] } as const;
  render(
    <>
      <Illustration drawing={drawing} testID="own" />
      <Illustration drawing={drawing} width={60} height={40} testID="sized" />
    </>,
  );
  const own = screen.getByTestId('own');
  expect(own).toHaveAttribute('aria-hidden', 'true');
  expect(own).toHaveAttribute('viewBox', '0 0 120 80');
  expect(own).toHaveAttribute('width', '120');
  expect(own.querySelector('path')).toHaveAttribute('stroke-width', '2');
  expect(screen.getByTestId('sized')).toHaveAttribute('width', '60');
});

test('without a picture the initials are an image named by the full name', () => {
  render(<Avatar name="Ada Lovelace" size="lg" />);
  const avatar = screen.getByRole('img', { name: 'Ada Lovelace' });
  expect(avatar).toHaveTextContent('AL');
});

test('a picture uses the name as its alt and falls back to initials when it fails to load', () => {
  const { rerender } = render(<Avatar name="Grace Hopper" src="a.png" size="sm" />);
  const img = screen.getByRole('img', { name: 'Grace Hopper' });
  expect(img.tagName).toBe('IMG');
  fireEvent.error(img);
  const fallback = screen.getByRole('img', { name: 'Grace Hopper' });
  expect(fallback.tagName).toBe('SPAN');
  expect(fallback).toHaveTextContent('GH');
  rerender(<Avatar name="Grace Hopper" src="b.png" />);
  expect(screen.getByRole('img', { name: 'Grace Hopper' }).tagName).toBe('IMG');
});

test('axe finds no violations', async () => {
  render(
    <>
      <Avatar name="Ada Lovelace" />
      <Avatar name="Grace Hopper" src="a.png" />
    </>,
  );
  expect(await a11yViolations()).toEqual([]);
});

test('an empty name renders a decorative avatar hidden from assistive technology', async () => {
  const { container } = render(<Avatar name="  " />);
  expect(screen.queryByRole('img')).toBeNull();
  expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  expect(await a11yViolations()).toEqual([]);
});

test('avatar fill, border, initials type and glyph foreground use the avatar and shared tokens', () => {
  render(
    <>
      <Avatar name="Ada Lovelace" testID="initials" />
      <Avatar name="123" testID="glyph" />
    </>,
  );
  const root = screen.getByTestId('initials');
  const initials = screen.getByTestId('initials-initials');
  const rootClasses = classSet(root);
  const initialsClasses = classSet(initials);
  expect(styleClasses(tokenStyles.root).length).toBeGreaterThan(0);
  for (const c of styleClasses(tokenStyles.root)) expect(rootClasses.has(c), c).toBe(true);
  for (const c of styleClasses(tokenStyles.initials)) expect(initialsClasses.has(c), c).toBe(true);
  for (const c of styleClasses(replacedStyles.root)) expect(rootClasses.has(c), c).toBe(false);
  for (const c of styleClasses(replacedStyles.initials)) expect(initialsClasses.has(c), c).toBe(false);
  const glyph = screen.getByTestId('glyph').querySelector('svg[data-icon="profile"]');
  if (!glyph) throw new Error('expected the person glyph');
  for (const c of styleClasses(tokenStyles.icon)) expect(classSet(glyph).has(c), c).toBe(true);
});
