export function parseTestTimeout(value: string | undefined): number {
  const parsed = Number(value);
  return value?.trim() && Number.isFinite(parsed) ? Math.min(300_000, Math.max(1_000, parsed)) : 30_000;
}

export const testTimeout = parseTestTimeout(process.env.RICE_UI_TEST_TIMEOUT_MS);
export const testTimeouts = { testTimeout, hookTimeout: testTimeout, env: { RICE_UI_TEST_TIMEOUT_MS: String(testTimeout) } };

// One Vitest worker policy for every jsdom and node suite. Vitest gives each isolated test file a fresh worker and waits a
// fixed 60 s for it to start; that wait is not configurable. On a shared CI host a forked worker (a new Node process)
// missed it. Worker threads start faster and avoid a new process per file, and up to 13 CI slots share one 32 core host, so a
// job uses at most 2 workers instead of every visible CPU. Isolation stays on.
export function testWorkers(env: Record<string, string | undefined> = process.env) {
  return { pool: 'threads' as const, maxWorkers: env.CI ? 2 : undefined };
}
