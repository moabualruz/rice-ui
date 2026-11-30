import type { ExplainTreeProps, GraphOutlineProps, ImpactPreviewProps } from '@moabualruz/rice-ui-core/contracts';
import type { ComponentProps } from 'react';
import { expectTypeOf, test } from 'vitest';

import type { ExplainTree } from './ExplainTree';
import type { GraphOutline } from './GraphOutline';
import type { ImpactPreview } from './ImpactPreview';

// The web graph views take exactly their shared contract props (docs/STANDARD.md); tsc fails on drift.
test('the graph views take exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof ExplainTree>>().toEqualTypeOf<ExplainTreeProps>();
  expectTypeOf<ComponentProps<typeof GraphOutline>>().toEqualTypeOf<GraphOutlineProps>();
  expectTypeOf<ComponentProps<typeof ImpactPreview>>().toEqualTypeOf<ImpactPreviewProps>();
});
