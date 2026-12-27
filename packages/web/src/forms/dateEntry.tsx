import { toCalendar } from '@internationalized/date';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DateFieldStateContext, DateSegment, type DateSegmentProps } from 'react-aria-components';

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

/** A DateSegment that carries the EntryProbe, for a DateInput that keeps its field state to itself (in a DatePicker). */
export function ProbedSegment({ onEntry, ...props }: DateSegmentProps & { onEntry: (partial: boolean) => void }) {
  const first = useContext(DateFieldStateContext)?.segments[0] === props.segment;
  return (
    <>
      {first ? <EntryProbe onEntry={onEntry} /> : null}
      <DateSegment {...props} />
    </>
  );
}

/**
 * True while the person is still in the field. A press elsewhere takes the focus before its click arrives; words that
 * appear in between would move the button away from under the pointer, so the field counts as left once the press ends.
 */
export function useInField(onFocusChange: ((focused: boolean) => void) | undefined) {
  const [inField, setInField] = useState(false);
  const pressed = useRef(false);
  const left = useRef(false);
  useEffect(() => {
    if (!inField) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const down = () => {
      pressed.current = true;
    };
    const up = () => {
      pressed.current = false;
      // The click follows in the same task as the end of the press.
      if (left.current) timer = setTimeout(() => left.current && setInField(false), 0);
    };
    const starts = ['pointerdown', 'mousedown'] as const;
    const ends = ['pointerup', 'pointercancel', 'mouseup', 'dragend'] as const;
    for (const type of starts) document.addEventListener(type, down, true);
    for (const type of ends) document.addEventListener(type, up, true);
    return () => {
      clearTimeout(timer);
      pressed.current = false;
      for (const type of starts) document.removeEventListener(type, down, true);
      for (const type of ends) document.removeEventListener(type, up, true);
    };
  }, [inField]);
  const change = (focused: boolean) => {
    left.current = !focused;
    if (focused) setInField(true);
    else if (!pressed.current) setInField(false);
    onFocusChange?.(focused);
  };
  return [inField, change] as const;
}

/**
 * The value React Aria gets, apart from the value of the form. While the entry is partial the form holds `whilePartial`
 * and React Aria keeps the value it had, because any other value would overwrite the typed segments.
 */
export function useDateEntry(value: string, whilePartial: string, emit: (value: string) => void) {
  const [held, setHeld] = useState<string | null>(null);
  const [seen, setSeen] = useState(value);
  const [mount, setMount] = useState(0);
  const [refresh, setRefresh] = useState(0);
  if (value !== seen) {
    setSeen(value);
    // A value from outside (a reset, a restored draft) replaces the partial entry.
    if (held !== null && value !== whilePartial) {
      setHeld(null);
      if (value === held) setRefresh(refresh + 1);
    }
  }
  return {
    /** Changes when the segments have to be mounted anew. */
    key: mount,
    /** Changes when React Aria needs a new object for a value it already holds, so that it fills the segments again. */
    refresh,
    shown: held ?? value,
    partial: held !== null,
    /** A whole value, or '' when the segments were cleared. */
    take: (next: string) => {
      if (next === held) setRefresh(refresh + 1);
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
      setMount(mount + 1);
    },
  };
}
