import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { Avatar } from './Avatar';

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
