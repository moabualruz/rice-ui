import { useLayoutEffect, useRef, useState } from 'react';

// A region that scrolls must be reachable with the keyboard (WCAG 2.1.1, axe scrollable-region-focusable). It joins the
// tab order only while its content actually overflows, so a short region adds no empty tab stop.
export function useScrollFocus<T extends HTMLElement>(active = true) {
  const ref = useRef<T>(null);
  const [scrolls, setScrolls] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    const check = () => setScrolls(el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1);
    check();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [active]);
  return { ref, tabIndex: scrolls ? 0 : undefined } as const;
}
