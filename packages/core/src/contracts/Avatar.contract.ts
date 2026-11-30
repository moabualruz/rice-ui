// The Avatar contract: the one props type the web (packages/web/src/ui/Avatar.tsx) and native
// (packages/native/src/Avatar.tsx) renderers take (docs/STANDARD.md). The avatar draws initials from a display name
// (avatarInitials in @moabualruz/rice-ui-core), or the person glyph when the picture and name are unavailable.

export type AvatarProps = {
  /** Display name; up to two initials come from it. */
  name?: string | null;
  /** Optional picture URL. Initials or the person glyph appear if it fails. */
  src?: string;
  /** Diameter in px, or a preset of 24, 32 or 40 px. Defaults to md. */
  size?: number | 'sm' | 'md' | 'lg';
  /** Overrides the display name for assistive technology. Pass null to make the avatar decorative. */
  label?: string | null;
  testID?: string;
};
