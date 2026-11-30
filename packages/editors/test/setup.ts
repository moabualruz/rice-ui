// Web renderer tests opt into jsdom with a `// @vitest-environment jsdom` docblock; the headless tests run in node.
import { afterEach } from 'vitest';

if (typeof window !== 'undefined') {
  await import('@testing-library/jest-dom/vitest');
  const { cleanup, configure } = await import('@testing-library/react');
  configure({ asyncUtilTimeout: Number(process.env.RICE_UI_TEST_TIMEOUT_MS) });
  afterEach(() => cleanup());
}
