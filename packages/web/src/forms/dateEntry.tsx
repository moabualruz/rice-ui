import { toCalendar } from '@internationalized/date';
import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { DateFieldStateContext } from 'react-aria-components';

// React Aria keeps a date that is not complete, or that does not exist, inside its segments: it calls onChange only with
// a whole value or null. A form that listens to onChange alone would keep the last whole value, or none, while something
// else stands on the screen. EntryProbe sees the segments, and useDateEntry tells the form about them while the typed
// segments stay as they are.

type FieldState = NonNullable<React.ContextType<typeof DateFieldStateContext>>;

/** True while the segments show something, but not the value the field holds. */
function isPartial(state: FieldState): boolean {
  const parts = state.segments.filter((segment) => segment.isEditable);
  const filled = parts.filter((segment) => !segment.isPlaceholder);
  if (filled.length === 0) return false;
  if (filled.length < parts.length || !state.value) return true;
  // Every segment is filled, but a date such as 30 February has not become the value.
  const value = toCalendar(state.value, state.calendar);
  return filled.some(({ type, value: shown }) => (type === 'year' || type === 'month' || type === 'day') && shown !== value[type]);
}

/** Sits inside a React Aria DateField and reports when its segments become partial, and when they stop being so. */
export function EntryProbe({ onEntry }: { onEntry: (partial: boolean) => void }) {
  const state = useContext(DateFieldStateContext);
  const partial = state ? isPartial(state) : false;
  const report = useRef(onEntry);
  report.current = onEntry;
  // Before the browser paints, so the screen never shows a cleared part while the form still holds the old value.
  useLayoutEffect(() => report.current(partial), [partial]);
  return null;
}

/**
 * The value React Aria gets, apart from the value of the form. While the entry is partial the form holds `whilePartial`
 * and React Aria keeps the value it had, because any other value would overwrite the typed segments.
 */
export function useDateEntry(value: string, whilePartial: string, emit: (value: string) => void) {
  const [held, setHeld] = useState<string | null>(null);
  const [seen, setSeen] = useState(value);
  const [epoch, setEpoch] = useState(0);
  if (value !== seen) {
    setSeen(value);
    // A value from outside (a reset, a restored draft) replaces the partial entry. The value React Aria still holds would
    // change nothing, so that one mounts the segments again.
    if (held !== null && value !== whilePartial) {
      setHeld(null);
      if (value === held) setEpoch(epoch + 1);
    }
  }
  return {
    key: epoch,
    shown: held ?? value,
    partial: held !== null,
    /** A whole value, or '' when the segments were cleared. */
    take: (next: string) => {
      setHeld(null);
      emit(next);
    },
    onEntry: (partial: boolean) => {
      if (partial && held === null) {
        setHeld(value);
        emit(whilePartial);
      } else if (!partial && held !== null) {
        // Typed back to the value React Aria already holds, or erased to empty: it calls no onChange for that.
        setHeld(null);
        emit(held);
      }
    },
    /** Empties the segments, also when the form's value was empty before. */
    clear: () => {
      setHeld(null);
      setEpoch(epoch + 1);
    },
  };
}
