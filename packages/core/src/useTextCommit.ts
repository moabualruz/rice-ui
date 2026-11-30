import { useCallback, useRef, useState } from 'react';

import type { TextCommit } from './fieldText.js';

// The commit boundary of a text field, shared by the web and native TextField. Every change passes the raw text through
// untouched (typing, paste, autocorrect and IME composition are never rewritten mid-edit); normalization and its
// explained rejection run once, at blur or at Enter outside a composition (the renderer decides when to call commit).
// A field without `value` is uncontrolled: the hook keeps the text, starting from `defaultValue`. Headless.

export type TextCommitOptions = {
  value?: string;
  defaultValue?: string;
  onChange?: (raw: string) => void;
  onCommit?: (value: string) => void;
  normalize?: (raw: string) => TextCommit;
  /** A read-only or disabled field never changes or commits. */
  isLocked?: boolean;
  onFocusChange?: (focused: boolean) => void;
};

export type TextCommitState = {
  /** The text to show. */
  value: string;
  focused: boolean;
  /** The message of the last rejected commit, cleared by the next change. */
  commitError: string | undefined;
  change: (raw: string) => void;
  commit: () => void;
  focus: (focused: boolean) => void;
};

export function useTextCommit(options: TextCommitOptions): TextCommitState {
  const [own, setOwn] = useState(options.defaultValue ?? '');
  const [commitError, setCommitError] = useState<string | undefined>(undefined);
  const [focused, setFocused] = useState(false);
  const latest = useRef(options);
  latest.current = options;
  const ownRef = useRef(own);
  ownRef.current = own;
  const set = useCallback((raw: string) => {
    if (latest.current.value === undefined) {
      ownRef.current = raw;
      setOwn(raw);
    }
    latest.current.onChange?.(raw);
  }, []);

  const commit = useCallback(() => {
    const { normalize, onCommit, isLocked } = latest.current;
    if (isLocked) return;
    const raw = latest.current.value ?? ownRef.current;
    const result: TextCommit = normalize ? normalize(raw) : { kind: 'ok', value: raw };
    if (result.kind === 'error') {
      setCommitError(result.message);
      return;
    }
    setCommitError(undefined);
    if (result.value !== raw) set(result.value);
    onCommit?.(result.value);
  }, [set]);

  const change = useCallback(
    (raw: string) => {
      if (latest.current.isLocked) return;
      setCommitError(undefined);
      set(raw);
    },
    [set],
  );

  const focus = useCallback(
    (next: boolean) => {
      setFocused(next);
      // Normalize first, then report the blur: a form library that validates on blur must see the committed value.
      if (!next) commit();
      latest.current.onFocusChange?.(next);
    },
    [commit],
  );

  return { value: options.value ?? own, focused, commitError, change, commit, focus };
}
