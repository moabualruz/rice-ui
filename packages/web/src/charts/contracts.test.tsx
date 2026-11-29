import type { BarChartProps, HistogramProps, LineChartProps, StackedRatioBarProps } from '@moabualruz/rice-ui-core/contracts';
import type { ComponentProps } from 'react';
import { expectTypeOf, test } from 'vitest';

import type { BarChart } from './BarChart';
import type { Histogram } from './Histogram';
import type { LineChart } from './LineChart';
import type { StackedRatioBar } from './StackedRatioBar';

// The web charts take exactly their shared contract props (docs/STANDARD.md); tsc fails on drift.
test('the charts take exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof LineChart>>().toEqualTypeOf<LineChartProps>();
  expectTypeOf<ComponentProps<typeof BarChart>>().toEqualTypeOf<BarChartProps>();
  expectTypeOf<ComponentProps<typeof Histogram>>().toEqualTypeOf<HistogramProps>();
  expectTypeOf<ComponentProps<typeof StackedRatioBar>>().toEqualTypeOf<StackedRatioBarProps>();
});
