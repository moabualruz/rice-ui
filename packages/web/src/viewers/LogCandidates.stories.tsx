import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo } from 'react';

import { LogViewer } from './LogViewer';
import { manyLines } from './samples';

// Bench only (ticket rice-ui-v1/21): the LogViewer over 0 and over 100,000 lines, so bench/log-memory.mjs can read the
// browser's heap, DOM size and scroll cost for both. Tagged `bench`: the catalog gate skips it. docs/viewers.md has the numbers.
function Many({ count }: { count: number }) {
  const lines = useMemo(() => manyLines(count), [count]);
  return <LogViewer label={`Log of ${count} lines`} lines={lines} defaultFollow={false} height={400} />;
}

const meta = { title: 'Bench/Log lines', tags: ['bench'], parameters: { layout: 'padded' }, render: () => <Many count={0} /> } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Lines0: Story = { render: () => <Many count={0} /> };
export const Lines10000: Story = { render: () => <Many count={10_000} /> };
export const Lines100000: Story = { render: () => <Many count={100_000} /> };
