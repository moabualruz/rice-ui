export function parseTestTimeout(value: string | undefined): number {
  const parsed = Number(value);
  return value?.trim() && Number.isFinite(parsed) ? Math.min(300_000, Math.max(1_000, parsed)) : 30_000;
}

export const testTimeout = parseTestTimeout(process.env.RICE_UI_TEST_TIMEOUT_MS);
export const testTimeouts = { testTimeout, hookTimeout: testTimeout, env: { RICE_UI_TEST_TIMEOUT_MS: String(testTimeout) } };
