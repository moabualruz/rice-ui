// The Avatar contract: the one props type the web (packages/web/src/ui/Avatar.tsx) and native
// (packages/native/src/Avatar.tsx) renderers take (docs/STANDARD.md). The avatar draws initials from a display name
// (avatarInitials in @moabualruz/rice-ui-core), or the person glyph when the name has no letter. A user picture is
// product media, not part of the kit.

export type AvatarProps = {
  /** Display name; up to two initials come from it. */
  name?: string | null;
  /** Diameter in px. Default 40. */
  size?: number;
  /** Accessible name. Omit it when the avatar is decoration inside a named control. */
  label?: string;
  testID?: string;
};
