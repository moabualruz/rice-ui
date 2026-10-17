import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

configure({ asyncUtilTimeout: Number(process.env.RICE_UI_TEST_TIMEOUT_MS) });
afterEach(() => cleanup());

// jsdom has no canvas; axe-core probes one while it checks icon ligatures. A null context is the documented answer.
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
