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

// One catalog-a11y chunk runs every story in the chunk across every look it checks. A single heavy story (for example a dense
// graph on WebKit) can consume a full test budget, so the chunk timeout scales with the story count and caps at the test
// budget maximum.
export function chunkTestTimeout(storyCount: number, looks = 2, env: NodeJS.ProcessEnv = process.env): number {
  const { test: testBudget, wait } = catalogTimeouts(env);
  const slots = Math.max(1, storyCount) * looks;
  return Math.min(1_800_000, Math.max(testBudget, testBudget + wait * slots));
}

export type CatalogEngine = 'chromium' | 'firefox' | 'webkit';

export function catalogEngines(env: NodeJS.ProcessEnv = process.env): CatalogEngine[] {
  return (env.PW_ENGINES ?? 'chromium').split(',').map((e) => e.trim()) as CatalogEngine[];
}

// Hosted runners have 4 CPUs and 16 GB. A Firefox worker can pass 2.5 GiB, so the engines container (14 GiB) gets three.
export function catalogWorkers(env: NodeJS.ProcessEnv = process.env): number | undefined {
  if (!env.CI) return undefined;
  return catalogEngines(env).some((engine) => engine !== 'chromium') ? 3 : 4;
}

export const catalogBudgets = catalogTimeouts();

// Chromium aborts in-flight loads with ERR_NETWORK_CHANGED when the host's network interfaces change, which a shared CI
// runner does whenever another job starts or stops a container; the story's module scripts then never run and the
// render wait used to sit out its whole budget. A story setup that lost requests to a network change is reloaded, a
// bounded number of times after a growing pause; any other failure is reported as before.
export const NETWORK_CHANGED = 'ERR_NETWORK_CHANGED';
export const STORY_SETUP_ATTEMPTS = 6;

// Network changes come in bursts (a container start adds and renames several interfaces), so a reload waits first:
// 1, 2, 4, 8 and 16 seconds, 31 seconds in all, still far inside one render wait.
export function storySetupDelay(attempt: number): number {
  return 1_000 * 2 ** Math.max(0, attempt - 1);
}

export function retryStorySetup(failures: readonly { code: string }[], attempt: number, attempts = STORY_SETUP_ATTEMPTS): boolean {
  return attempt < attempts && failures.some((failure) => failure.code === NETWORK_CHANGED);
}
