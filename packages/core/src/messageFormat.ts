// formatMessage lives apart from i18n.ts so headless models (controlStatus.ts) can fill their words without importing
// the i18n module, whose catalog imports those models' English defaults.

/** formatMessage fills `{name}` placeholders from values; an unknown placeholder stays as written. */
export function formatMessage(template: string, values: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => (Object.hasOwn(values, name) ? String(values[name]) : whole));
}
