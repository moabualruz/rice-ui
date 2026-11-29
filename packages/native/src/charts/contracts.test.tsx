import type { BarChartProps, HistogramProps, LineChartProps, StackedRatioBarProps } from '@moabualruz/rice-ui-core/contracts';
import type { ComponentProps } from 'react';

import type { LineChart } from '../LineChart.tsx';
import type { Histogram } from './Histogram.tsx';
import type { BarChart } from './SeriesCharts.tsx';
import type { StackedRatioBar } from './StackedRatioBar.tsx';

// Compile-time: the native charts take exactly their shared contract props (docs/STANDARD.md); tsc fails on drift.
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const sameProps: [
  Equal<ComponentProps<typeof LineChart>, LineChartProps>,
  Equal<ComponentProps<typeof BarChart>, BarChartProps>,
  Equal<ComponentProps<typeof Histogram>, HistogramProps>,
  Equal<ComponentProps<typeof StackedRatioBar>, StackedRatioBarProps>,
] = [true, true, true, true];

test('the charts take exactly the shared contract props', () => {
  expect(sameProps.every(Boolean)).toBe(true);
});
