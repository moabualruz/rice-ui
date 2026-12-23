import type { IconName, IconTone } from '../icons.js';

// The IconButton contract: the one props type the web (packages/web/src/ui/IconButton.tsx) and native
// (packages/native/src/IconButton.tsx) renderers take (docs/STANDARD.md, docs/icons.md). An icon-only button has no
// visible text, so its accessible name is required by type. The prop names follow the Button contract: onPress and
// isDisabled, with the former web onClick and disabled kept as deprecated aliases so no call site breaks.

export type IconButtonProps = {
  /** A kit or registered icon name (@moabualruz/rice-ui-core/icons); logical names mirror in right-to-left. */
  icon: IconName;
  /** The accessible name (web aria-label and title, native accessibilityLabel). Required: the button shows no text. */
  label: string;
  onPress?: () => void;
  /** @deprecated Use onPress. Kept for the former web HTML button. */
  onClick?: () => void;
  isDisabled?: boolean;
  /** @deprecated Use isDisabled. */
  disabled?: boolean;
  /** A toggle: true or false makes it a pressed or not pressed toggle button; undefined is a plain button. */
  isPressed?: boolean;
  /** For a button that opens a menu or a disclosure. */
  isExpanded?: boolean;
  /** @deprecated Use isPressed. Kept for the former web HTML button: the type checker does not report a dropped name with a hyphen. */
  'aria-pressed'?: boolean;
  /** @deprecated Use isExpanded. */
  'aria-expanded'?: boolean;
  /** Web only. Ignored on native. */
  'aria-controls'?: string;
  /** The token role of the glyph. Default: the button's own quiet color (fg2, fg on hover). */
  tone?: IconTone;
  testID?: string;
};
