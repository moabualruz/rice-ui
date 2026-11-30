/** Native authoring device class, matching the native proof classes (ios-phone, ios-tablet, android-phone, android-tablet).
 * The line is the shortest window side, Android's smallest-width 600 dp tablet qualifier: it holds in both orientations and
 * separates every current iPhone (shortest side at most 440 pt) from every iPad (at least 744 pt). Web editors use the
 * separate (max-width: 767px) browser query in web/CompactSectionNav.tsx. */
export const NATIVE_TABLET_SHORTEST_SIDE = 600;
export type NativeDeviceClass = 'phone' | 'tablet';
export function nativeDeviceClass({ width, height }: { readonly width: number; readonly height: number }): NativeDeviceClass {
  return Math.min(width, height) < NATIVE_TABLET_SHORTEST_SIDE ? 'phone' : 'tablet';
}
