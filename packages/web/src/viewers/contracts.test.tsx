import type { DiffProps, LogViewerProps, TimelineProps } from '@moabualruz/rice-ui-core/contracts';
import type { ComponentProps } from 'react';
import { expectTypeOf, test } from 'vitest';

import type { Diff } from './Diff';
import type { LogViewer } from './LogViewer';
import type { Timeline } from './Timeline';

// The web viewers take exactly their shared contract props (docs/STANDARD.md); tsc fails on drift.
test('the viewers take exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof Diff>>().toEqualTypeOf<DiffProps>();
  expectTypeOf<ComponentProps<typeof LogViewer>>().toEqualTypeOf<LogViewerProps>();
  expectTypeOf<ComponentProps<typeof Timeline>>().toEqualTypeOf<TimelineProps>();
});
