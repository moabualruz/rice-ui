import type { Redaction, RedactionLabels } from '../listStates.js';

// The RedactedValue contract: the one props type the web (packages/web/src/data/states.tsx) and native
// (packages/native/src/data/states.tsx) renderers both take (docs/STANDARD.md).

export type RedactedValueProps = { value: Redaction; labels?: Partial<RedactionLabels> };
