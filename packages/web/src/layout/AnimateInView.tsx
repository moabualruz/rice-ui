import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { type ReactNode, useEffect, useRef, useState } from 'react';

// AnimateInView reveals its content with a short entrance animation when it scrolls into view (IntersectionObserver),
// for landing and overview pages. Motion is decoration only: the content is in the document and read by assistive
// technology from the start, the durations come from the motion tokens (zero under reduced motion), and with reduced
// motion or without IntersectionObserver the content is shown at once. Directions are logical, so they mirror in
// right-to-left layouts.

const fadeUp = stylex.keyframes({ from: { opacity: 0, transform: 'translateY(16px)' }, to: { opacity: 1, transform: 'none' } });
const fadeIn = stylex.keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });
const scaleIn = stylex.keyframes({ from: { opacity: 0, transform: 'scale(0.96)' }, to: { opacity: 1, transform: 'none' } });
const fromStart = stylex.keyframes({ from: { opacity: 0, marginInlineStart: '-24px' }, to: { opacity: 1, marginInlineStart: '0px' } });
const fromEnd = stylex.keyframes({ from: { opacity: 0, marginInlineStart: '24px' }, to: { opacity: 1, marginInlineStart: '0px' } });

const s = stylex.create({
  base: { minWidth: 0 },
  waiting: { opacity: 0 },
  shown: { animationDuration: `calc(${t.durBase} * 3)`, animationTimingFunction: t.easeOut, animationFillMode: 'both' },
  'fade-up': { animationName: fadeUp },
  'fade-in': { animationName: fadeIn },
  'scale-in': { animationName: scaleIn },
  'fade-start': { animationName: fromStart },
  'fade-end': { animationName: fromEnd },
});

export type AnimateInViewProps = {
  children: ReactNode;
  /** The entrance: up, fade, scale, or from the inline start or end. Defaults to fade-up. */
  animation?: 'fade-up' | 'fade-in' | 'scale-in' | 'fade-start' | 'fade-end';
  /** Milliseconds to wait after the content comes into view, to stagger siblings. */
  delay?: number;
  /** Share of the content that must be visible before it is revealed. Defaults to 0.15. */
  threshold?: number;
  /** Reveal once (the default), or hide again when the content leaves the view. */
  once?: boolean;
  /** The element to render. Defaults to div. */
  as?: 'div' | 'section' | 'li' | 'span';
};

const reducedMotion = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Motion needs a browser with IntersectionObserver and no reduced motion; without a window (a server render) the
// content is shown as it is.
const canMove = () => typeof window !== 'undefined' && typeof IntersectionObserver !== 'undefined' && !reducedMotion();

export function AnimateInView({ children, animation = 'fade-up', delay = 0, threshold = 0.15, once = true, as: Tag = 'div' }: AnimateInViewProps) {
  const ref = useRef<HTMLElement>(null);
  // Without motion (reduced motion, or no IntersectionObserver to time an entrance) the content is shown as it is: no
  // keyframes and no stagger delay. This is decided during the first render, so nothing starts at opacity 0.
  const [motion, setMotion] = useState(canMove);
  const [shown, setShown] = useState(() => !motion);
  useEffect(() => {
    const element = ref.current;
    if (!element || !canMove()) {
      setMotion(false);
      setShown(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setShown(true);
          if (once) observer.disconnect();
        } else if (!once) setShown(false);
      },
      { threshold, rootMargin: '0px 0px -40px 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [threshold, once]);
  return (
    <Tag
      ref={ref as never}
      data-state={shown ? 'shown' : 'waiting'}
      data-motion={motion ? 'entrance' : 'none'}
      style={motion && shown && delay > 0 ? { animationDelay: `${delay}ms` } : undefined}
      {...stylex.props(s.base, !shown ? s.waiting : motion ? [s.shown, s[animation]] : null)}
    >
      {children}
    </Tag>
  );
}
