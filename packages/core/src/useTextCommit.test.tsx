import { act, renderHook } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { singleLine } from './fieldText';
import { useTextCommit } from './useTextCommit';

test('an uncontrolled field keeps its text and commits the normalized value on blur', () => {
  const onCommit = vi.fn();
  const onChange = vi.fn();
  const onFocusChange = vi.fn();
  const { result } = renderHook(() => useTextCommit({ defaultValue: 'a', onChange, onCommit, normalize: singleLine, onFocusChange }));
  expect(result.current.value).toBe('a');
  act(() => result.current.focus(true));
  expect(result.current.focused).toBe(true);
  act(() => result.current.change('  two\nlines '));
  expect(result.current.value).toBe('  two\nlines ');
  expect(onCommit).not.toHaveBeenCalled();
  act(() => result.current.focus(false));
  expect(result.current.value).toBe('two lines');
  expect(onChange).toHaveBeenLastCalledWith('two lines');
  expect(onCommit).toHaveBeenCalledWith('two lines');
  // The blur is reported after the committed value is in place.
  expect(onFocusChange.mock.calls).toEqual([[true], [false]]);
});

test('a controlled field reports changes and a rejected commit keeps the text with its message', () => {
  const onChange = vi.fn();
  const onCommit = vi.fn();
  const normalize = (raw: string) => (raw.length > 2 ? { kind: 'error' as const, code: 'long', message: 'Too long.' } : { kind: 'ok' as const, value: raw });
  const { result, rerender } = renderHook(({ value }) => useTextCommit({ value, onChange, onCommit, normalize }), { initialProps: { value: 'abc' } });
  act(() => result.current.commit());
  expect(result.current.commitError).toBe('Too long.');
  expect(onCommit).not.toHaveBeenCalled();
  act(() => result.current.change('ab'));
  expect(onChange).toHaveBeenCalledWith('ab');
  expect(result.current.commitError).toBeUndefined();
  expect(result.current.value).toBe('abc');
  rerender({ value: 'ab' });
  act(() => result.current.commit());
  expect(onCommit).toHaveBeenCalledWith('ab');
});

test('a locked field never changes or commits', () => {
  const onChange = vi.fn();
  const onCommit = vi.fn();
  const { result } = renderHook(() => useTextCommit({ value: 'x', onChange, onCommit, isLocked: true }));
  act(() => result.current.change('y'));
  act(() => result.current.focus(false));
  expect(onChange).not.toHaveBeenCalled();
  expect(onCommit).not.toHaveBeenCalled();
});
