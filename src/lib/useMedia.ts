import { useEffect, useState } from 'react';

// useMedia tracks one media query, so layout decisions CSS cannot make (whether the drawer is a standing
// column or an overlay to keep inert) follow the same breakpoints as the styles.
export function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const change = () => setOn(m.matches);
    change();
    m.addEventListener('change', change);
    return () => m.removeEventListener('change', change);
  }, [query]);
  return on;
}
