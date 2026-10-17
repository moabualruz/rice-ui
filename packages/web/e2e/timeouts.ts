export function parseCatalogTimeout(value: string | undefined, fallback: number, minimum = 1_000, maximum = 600_000): number {
  const parsed = Number(value);
  return value?.trim() && Number.isFinite(parsed) ? Math.min(maximum, Math.max(minimum, Math.trunc(parsed))) : fallback;
}

export function catalogTimeouts(env: NodeJS.ProcessEnv = process.env) {
  const wait = parseCatalogTimeout(env.RICE_UI_CATALOG_WAIT_MS, 120_000);
  const test = Math.max(wait, parseCatalogTimeout(env.RICE_UI_CATALOG_TEST_TIMEOUT_MS, 300_000, 1_000, 1_800_000));
  const global = Math.max(test, parseCatalogTimeout(env.RICE_UI_CATALOG_GLOBAL_TIMEOUT_MS, 5_400_000, 1_000, 21_600_000));
  const diagnostic = parseCatalogTimeout(env.RICE_UI_CATALOG_DIAGNOSTIC_TIMEOUT_MS, 1_000, 100, 30_000);
  return { wait, test, global, diagnostic };
}

export const catalogBudgets = catalogTimeouts();
