import { useEffect, useState, type DependencyList } from 'react';

// useLoad runs load whenever deps change and keeps only the latest answer: a response that lands after
// a newer request started is dropped, so a slow reply for an old id or scope never overwrites the
// current one. keep leaves the previous data on screen while a refetch is in flight (live refreshes);
// without it the view shows its loading state for the new request. load returning undefined skips
// the fetch (nothing to load yet).
export function useLoad<T>(load: () => Promise<T> | undefined, deps: DependencyList, keep = false) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let latest = true;
    if (!keep) setData(null);
    setError(null);
    load()
      ?.then((d) => latest && setData(d))
      .catch((e) => latest && setError(String(e)));
    return () => {
      latest = false;
    };
  }, deps);

  return { data, error };
}
