import { useEffect, useRef, useState, type DependencyList } from 'react';

// useLoad runs load whenever deps change. Without keep it shows only the latest request's answer (a
// slow reply for an old id or scope never lands) and the loading state until it arrives. keep is for
// live refreshes: the previous data stays on screen while a refetch is in flight, and any answer newer
// than the one shown replaces it, so refetches that come faster than answers (a busy change stream)
// never starve the view; an answer older than the one shown is still dropped. load returning undefined
// skips the fetch (nothing to load yet).
export function useLoad<T>(load: () => Promise<T> | undefined, deps: DependencyList, keep = false) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(0); // requests started
  const shown = useRef(0); // the request whose answer is on screen

  useEffect(() => {
    const n = ++asked.current;
    if (!keep) setData(null);
    setError(null);
    load()
      ?.then((d) => {
        if (n === asked.current || (keep && n > shown.current)) {
          shown.current = n;
          setData(d);
        }
      })
      .catch((e) => n === asked.current && setError(String(e)));
  }, deps);

  return { data, error };
}
