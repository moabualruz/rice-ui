import type { IconName, IconTone } from '../icons.js';

// The Icon contract: the one props type the web (packages/web/src/ui/Icon.tsx) and native (packages/native/src/icons/Icon.tsx)
// renderers take (docs/STANDARD.md, docs/icons.md). An icon is decoration: it has no accessible name of its own, and the
// control or text beside it names it (an icon-only control takes a required label). Logical names (back, previous, next,
// disclosure, forward) mirror in right-to-left layouts.

export type IconProps = {
  /** A kit name or a product name declared in IconRegistry and added with registerIcons. */
  name: IconName;
  /** Width and height in px. Default 16. */
  size?: number;
  /** The token role that paints the glyph. Default `current`: the surrounding text color (native: the theme fg). */
  tone?: IconTone;
  testID?: string;
};
