import { act, renderHook } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import { createEditHistory, EditHistoryError, useEditHistory } from './editHistory.js';

const rename = { label: 'Rename', changes: [{ field: 'name', before: 'a', after: 'b' }] };
const retitle = { label: 'Retitle', changes: [{ field: 'title', before: 'x', after: 'y' }] };

describe('createEditHistory', () => {
  test('undo and redo walk the transactions; a new commit drops the redo branch', () => {
    const h = createEditHistory();
    h.commit(rename);
    h.commit(retitle);
    expect(h.getSnapshot()).toMatchObject({ canUndo: true, canRedo: false, undoCount: 2, nextUndo: retitle });
    expect(h.undo()).toEqual(retitle);
    expect(h.getSnapshot()).toMatchObject({ canRedo: true, nextRedo: retitle, nextUndo: rename });
    expect(h.redo()).toEqual(retitle);
    h.undo();
    h.commit({ label: 'Other', changes: [{ field: 'n', before: '1', after: '2' }] });
    expect(h.getSnapshot()).toMatchObject({ canRedo: false, redoCount: 0, undoCount: 2 });
  });

  test('drops unchanged fields and ignores an empty transaction', () => {
    const h = createEditHistory();
    const listener = vi.fn();
    h.subscribe(listener);
    h.commit({ label: 'Nothing', changes: [{ field: 'a', before: 'same', after: 'same' }] });
    expect(listener).not.toHaveBeenCalled();
    h.commit({
      label: 'Mixed',
      changes: [
        { field: 'a', before: '1', after: '1' },
        { field: 'b', before: '1', after: '2' },
      ],
    });
    expect(h.getSnapshot().nextUndo?.changes).toEqual([{ field: 'b', before: '1', after: '2' }]);
  });

  test('keeps at most limit undo steps, returns null at either end, and clears', () => {
    const h = createEditHistory(2);
    for (const n of ['1', '2', '3']) h.commit({ label: n, changes: [{ field: 'f', before: '', after: n }] });
    expect(h.getSnapshot().undoCount).toBe(2);
    expect(h.undo()?.label).toBe('3');
    expect(h.undo()?.label).toBe('2');
    expect(h.undo()).toBeNull();
    h.redo();
    h.redo();
    expect(h.redo()).toBeNull();
    const before = h.getSnapshot();
    expect(h.getSnapshot()).toBe(before);
    h.clear();
    expect(h.getSnapshot()).toMatchObject({ canUndo: false, canRedo: false });
    const listener = vi.fn();
    const off = h.subscribe(listener);
    h.clear();
    expect(listener).not.toHaveBeenCalled();
    off();
  });

  test('rejects a limit that is not a positive whole number', () => {
    expect(() => createEditHistory(0)).toThrow(EditHistoryError);
    expect(() => createEditHistory(1.5)).toThrow(/positive whole number/);
  });
});

describe('useEditHistory', () => {
  test('re-renders on every change of an owned history', () => {
    const { result } = renderHook(() => useEditHistory(undefined, 10));
    expect(result.current.canUndo).toBe(false);
    act(() => result.current.commit(rename));
    expect(result.current).toMatchObject({ canUndo: true, nextUndo: rename });
    act(() => {
      result.current.undo();
    });
    expect(result.current).toMatchObject({ canUndo: false, canRedo: true });
    act(() => {
      result.current.redo();
    });
    expect(result.current.canUndo).toBe(true);
  });

  test('shares a history passed in', () => {
    const shared = createEditHistory();
    const { result } = renderHook(() => useEditHistory(shared));
    act(() => shared.commit(retitle));
    expect(result.current.history).toBe(shared);
    expect(result.current.nextUndo?.label).toBe('Retitle');
  });
});
