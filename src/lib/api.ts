// Minimal typed client for the rice-observe REST face. The full openapi-fetch client generated from
// openapi.json is a follow-up; this hand-written slice keeps the Item shape in sync with CONTRACT.md.

export type Item = {
  id: string;
  kind: string;
  title: string;
  status: string;
  blockedBy: number;
  unblocks: number;
};

// getFrontier fetches the open, unblocked work, optionally scoped to a workspace or repo.
export async function getFrontier(scope = ''): Promise<Item[]> {
  const q = scope ? `?scope=${encodeURIComponent(scope)}` : '';
  const res = await fetch(`/api/frontier${q}`);
  if (!res.ok) throw new Error(`frontier request failed: ${res.status}`);
  const body = (await res.json()) as { items?: Item[] };
  return body.items ?? [];
}

export type SourceInfo = { name: string; kind: string; repo: string };
export type Settings = {
  mode: string;
  isolation: string;
  addr: string;
  storePath: string;
  sources: SourceInfo[];
};

// getConfig fetches the running configuration (no secret values) for the Config view.
export async function getConfig(): Promise<Settings> {
  const res = await fetch('/api/config');
  if (!res.ok) throw new Error(`config request failed: ${res.status}`);
  return (await res.json()) as Settings;
}
