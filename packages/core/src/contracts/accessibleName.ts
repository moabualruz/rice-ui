/**
 * Names a component's region or group for assistive technology: `aria-label` (the web spelling) or `accessibilityLabel`
 * (the native spelling). Either one is enough on both platforms; when both are given, the platform's own spelling wins.
 */
export type AccessibleName = { 'aria-label': string; accessibilityLabel?: string } | { 'aria-label'?: string; accessibilityLabel: string };

/** accessibleName returns the name in the spelling the platform prefers, falling back to the other one. */
export function accessibleName(props: AccessibleName, prefer: 'web' | 'native'): string {
  const web = props['aria-label'];
  const native = props.accessibilityLabel;
  return (prefer === 'web' ? (web ?? native) : (native ?? web)) as string;
}
