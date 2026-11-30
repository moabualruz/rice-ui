import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, test, vi } from 'vitest';

import { classifyDeviceFailure, createFeedback, deviceTone, type FeedbackAdapter, FeedbackProvider, hapticForTone, isDeviceFailure, useFeedback } from './feedback.js';

describe('feedback adapter', () => {
  test('notify shows the toast and fires the haptic of its tone', () => {
    const adapter = { haptic: vi.fn(), toast: vi.fn() };
    const feedback = createFeedback(adapter);
    feedback.notify({ title: 'Saved', tone: 'success' });
    expect(adapter.toast).toHaveBeenCalledWith({ title: 'Saved', tone: 'success' });
    expect(adapter.haptic).toHaveBeenCalledWith('success');
    feedback.haptic('selection');
    expect(adapter.haptic).toHaveBeenLastCalledWith('selection');
  });

  test('maps every tone, and info or none to a selection tick', () => {
    expect([hapticForTone('success'), hapticForTone('warn'), hapticForTone('danger'), hapticForTone('info'), hapticForTone(undefined)]).toEqual([
      'success',
      'warning',
      'error',
      'selection',
      'selection',
    ]);
  });

  test('a throwing haptic never stops the toast, and no adapter does nothing', () => {
    const toast = vi.fn();
    createFeedback({
      haptic: () => {
        throw new Error('no vibrator');
      },
      toast,
    }).notify({ title: 'Failed', tone: 'danger' });
    expect(toast).toHaveBeenCalled();
    expect(() => createFeedback().notify({ title: 'x' })).not.toThrow();
  });

  test('useFeedback reads the nearest provider, and does nothing outside one', () => {
    const adapter: FeedbackAdapter = { haptic: vi.fn() };
    const wrapper = ({ children }: { children: ReactNode }) => <FeedbackProvider adapter={adapter}>{children}</FeedbackProvider>;
    const { result } = renderHook(() => useFeedback(), { wrapper });
    result.current.haptic('warning');
    expect(adapter.haptic).toHaveBeenCalledWith('warning');
    const bare = renderHook(() => useFeedback());
    expect(() => bare.result.current.notify({ title: 'x' })).not.toThrow();
  });
});

describe('device dispositions', () => {
  test('classifies standard error names', () => {
    expect(classifyDeviceFailure({ name: 'NotAllowedError' })).toBe('denied');
    expect(classifyDeviceFailure({ name: 'SecurityError' })).toBe('denied');
    expect(classifyDeviceFailure({ name: 'NotFoundError' })).toBe('unavailable');
    expect(classifyDeviceFailure({ name: 'AbortError' })).toBe('interrupted');
    expect(classifyDeviceFailure(new Error('boom'))).toBe('error');
    expect(classifyDeviceFailure(null)).toBe('error');
  });

  test('only failures have a message, each with a tone', () => {
    expect(isDeviceFailure('ready')).toBe(false);
    expect(isDeviceFailure('denied')).toBe(true);
    expect([deviceTone('denied'), deviceTone('error'), deviceTone('canceled'), deviceTone('offline')]).toEqual(['danger', 'danger', 'info', 'warn']);
  });
});
