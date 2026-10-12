// biome-ignore-all lint/a11y/useSemanticElements: a windowed grid cannot be a table element, rows are absolutely positioned
// biome-ignore-all lint/a11y/useFocusableInteractive: bench only, the rows and cells are not interactive here
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useRef } from 'react';

// Bench only (ticket rice-ui-v1/18): the same 10,000 rows as the DataTable "Virtualized" story, windowed with
// @tanstack/react-virtual 3.14.15 over a hand written role="grid" (aria-rowcount, aria-rowindex, one row at a time in the
// DOM). It exists to measure scroll cost and axe behavior against React Aria's Virtualizer; docs/data-display.md records
// the numbers. It is not a component and is not exported.
type Row = { id: string; name: string; status: string; ms: number };
const rows: Row[] = Array.from({ length: 10_000 }, (_, i) => ({
  id: `r${i}`,
  name: `job-${i + 1}`,
  status: ['success', 'danger', 'info', 'warn'][i % 4] as string,
  ms: 100 + ((i * 37) % 900),
}));
const ROW = 40;

function Grid({ height = 360 }: { height?: number }) {
  const scroll = useRef<HTMLDivElement>(null);
  const virtual = useVirtualizer({ count: rows.length, getScrollElement: () => scroll.current, estimateSize: () => ROW, overscan: 8 });
  const cell = { padding: 8, boxSizing: 'border-box', overflow: 'hidden', flex: 1 } as const;
  return (
    <div
      ref={scroll}
      role="grid"
      aria-label="Ten thousand runs, tanstack virtual"
      aria-rowcount={rows.length + 1}
      aria-colcount={3}
      tabIndex={0}
      style={{ height, overflow: 'auto', position: 'relative', fontVariantNumeric: 'tabular-nums' }}
    >
      <div role="row" aria-rowindex={1} style={{ display: 'flex', position: 'sticky', top: 0, zIndex: 1, background: 'var(--bg)', height: 34 }}>
        {['Name', 'Status', 'Duration (ms)'].map((h, i) => (
          <div key={h} role="columnheader" aria-colindex={i + 1} style={cell}>
            {h}
          </div>
        ))}
      </div>
      <div style={{ height: virtual.getTotalSize(), position: 'relative' }}>
        {virtual.getVirtualItems().map((item) => {
          const r = rows[item.index] as Row;
          return (
            <div
              key={r.id}
              role="row"
              aria-rowindex={item.index + 2}
              style={{ display: 'flex', position: 'absolute', top: 0, insetInline: 0, height: ROW, transform: `translateY(${item.start}px)` }}
            >
              <div role="rowheader" aria-colindex={1} style={cell}>
                {r.name}
              </div>
              <div role="gridcell" aria-colindex={2} style={cell}>
                {r.status}
              </div>
              <div role="gridcell" aria-colindex={3} style={cell}>
                {r.ms}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const meta = { title: 'Bench/TanStackVirtualGrid', component: Grid, parameters: { layout: 'padded' } } satisfies Meta<typeof Grid>;
export default meta;
type Story = StoryObj<typeof meta>;

export const TenThousandRows: Story = {};
