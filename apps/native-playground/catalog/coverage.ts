// coverage.ts: the check behind the manifest-driven catalog test (ticket rice-ui-v1/11). A manifest entry that the
// native platform offers must have catalog cases, every case must have a renderer and expected texts, and nothing in
// the catalog may name a component the manifest does not know.
export type ManifestEntry = { name: string; package: string; kind: string; platforms: { native?: { status: string } } };

// The native packages: the kit and the native renderers of the authoring editors.
export const NATIVE_PACKAGES = ['@moabualruz/rice-ui-native', '@moabualruz/rice-ui-editors/native'];

export function nativeComponents(entries: ManifestEntry[]): string[] {
  return entries.filter((e) => NATIVE_PACKAGES.includes(e.package) && e.platforms.native?.status === 'available').map((e) => e.name);
}

export function catalogProblems(
  entries: ManifestEntry[],
  meta: Record<string, Record<string, { expect?: string[]; labels?: string[] }>>,
  cases: Record<string, Record<string, unknown>>,
): string[] {
  const problems: string[] = [];
  const names = nativeComponents(entries);
  for (const name of names) {
    if (!meta[name] || Object.keys(meta[name]).length === 0) problems.push(`${name}: a native export in the manifest has no catalog case`);
    if (!cases[name]) problems.push(`${name}: no renderers`);
  }
  for (const name of Object.keys(meta)) {
    if (!names.includes(name)) problems.push(`${name}: in the catalog but not a native component of the manifest`);
    for (const c of Object.keys(meta[name] ?? {})) {
      if (!cases[name]?.[c]) problems.push(`${name}/${c}: case has no renderer`);
      if ((meta[name]?.[c]?.expect?.length ?? 0) + (meta[name]?.[c]?.labels?.length ?? 0) === 0) problems.push(`${name}/${c}: case expects no text or label`);
    }
    for (const c of Object.keys(cases[name] ?? {})) if (!meta[name]?.[c]) problems.push(`${name}/${c}: renderer has no meta entry`);
  }
  return problems;
}
