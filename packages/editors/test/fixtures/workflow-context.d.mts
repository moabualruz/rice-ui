import type { DraftContext, PrivateDraftStorage } from '../../src/workflow/types.js';

export function workflowContext(overrides?: Record<string, unknown>): DraftContext;
export function memoryStorage(): { rows: Map<string, string>; port: PrivateDraftStorage };
export function sequentialIds(prefix?: string): () => string;
