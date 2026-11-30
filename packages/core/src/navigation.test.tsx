import { renderHook } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { backOwners, backSwipeTravel, createBackOwners, EDGE_BACK_WIDTH, requestBack, startsAtBackEdge, useBackOwner } from './navigation';

test('one Back reaches the newest overlay first, and a protected draft only when nothing is in front of it', () => {
  const owners = createBackOwners();
  const calls: string[] = [];
  const draft = owners.reserve('protected-draft', () => calls.push('draft'));
  expect(owners.hasOwner()).toBe(true);
  expect(owners.hasForeground()).toBe(false);
  const dialog = owners.reserve('overlay', () => calls.push('dialog'));
  const menu = owners.reserve('menu', () => calls.push('menu'));
  expect(owners.hasForeground()).toBe(true);
  expect(owners.dispatch()).toBe(true);
  menu();
  expect(owners.dispatch()).toBe(true);
  dialog();
  expect(owners.dispatch()).toBe(true);
  draft();
  expect(owners.dispatch()).toBe(false);
  expect(owners.hasOwner()).toBe(false);
  expect(calls).toEqual(['menu', 'dialog', 'draft']);
});

test('requestBack navigates only when no owner takes the request', () => {
  const owners = createBackOwners();
  const navigate = vi.fn();
  expect(requestBack(navigate, owners)).toBe(true);
  expect(navigate).toHaveBeenCalledTimes(1);
  const release = owners.reserve('overlay', () => {});
  expect(requestBack(navigate, owners)).toBe(false);
  expect(navigate).toHaveBeenCalledTimes(1);
  release();
});

test('the default owners serve requestBack and useBackOwner, and the hook calls the latest callback while active', () => {
  const first = vi.fn();
  const second = vi.fn();
  const { rerender, unmount } = renderHook(({ active, onBack }) => useBackOwner('overlay', active, onBack), { initialProps: { active: true, onBack: first } });
  rerender({ active: true, onBack: second });
  expect(backOwners.dispatch()).toBe(true);
  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalledTimes(1);
  rerender({ active: false, onBack: second });
  const navigate = vi.fn();
  expect(requestBack(navigate)).toBe(true);
  expect(navigate).toHaveBeenCalledTimes(1);
  unmount();
});

test('the edge Back swipe starts at the leading edge and travels toward the trailing edge', () => {
  expect(startsAtBackEdge(EDGE_BACK_WIDTH, 400, 'ltr')).toBe(true);
  expect(startsAtBackEdge(EDGE_BACK_WIDTH + 1, 400, 'ltr')).toBe(false);
  expect(startsAtBackEdge(400 - EDGE_BACK_WIDTH, 400, 'rtl')).toBe(true);
  expect(startsAtBackEdge(10, 400, 'rtl')).toBe(false);
  expect(backSwipeTravel(30, 'ltr')).toBe(30);
  expect(backSwipeTravel(-30, 'rtl')).toBe(30);
});
