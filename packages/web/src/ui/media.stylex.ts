import * as stylex from '@stylexjs/stylex';

// The design's breakpoints (tokens.css RESPONSIVE) and the hover gate, as StyleX keys. 1439 turns a standing
// side panel into an overlay, 1100 narrows search and charts, 900 makes the navigation rail an overlay and
// hides secondary columns, 600 hides the rest. Hover styles apply only where a pointer can hover, so touch
// never sticks a hover state.
export const bp = stylex.defineConsts({
  hover: '@media (hover: hover)',
  belowWide: '@media (max-width: 1439px)',
  mid: '@media (max-width: 1100px)',
  narrow: '@media (max-width: 900px)',
  small: '@media (max-width: 600px)',
});
