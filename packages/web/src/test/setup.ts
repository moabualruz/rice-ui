import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

import { testTimeout } from '../../../../scripts/test-timeouts';

configure({ asyncUtilTimeout: testTimeout });
afterEach(() => cleanup());

// jsdom has no canvas; axe-core probes one while it checks icon ligatures. A null context is the documented answer.
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
