import * as stylex from '@stylexjs/stylex';

// The design's breakpoints (tokens.css RESPONSIVE) and the hover gate, as StyleX keys. 1679 compacts
// the wide table (the design's fixed columns leave ITEM a few pixels beside the drawer at 1440); 1439 turns the
// drawer into an overlay, 1100 narrows the search and charts, 900 makes the rail an overlay and hides
// the crumbs and md columns, 600 hides the fields and sm columns. Hover styles apply only where a
// pointer can hover, so touch never sticks a hover state.
export const bp = stylex.defineConsts({
  hover: '@media (hover: hover)',
  dense: '@media (max-width: 1679px)',
  belowWide: '@media (max-width: 1439px)',
  mid: '@media (max-width: 1100px)',
  narrow: '@media (max-width: 900px)',
  small: '@media (max-width: 600px)',
});
