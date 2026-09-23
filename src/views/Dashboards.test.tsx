import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { Dashboards } from './Dashboards';
import type { Stats } from '../lib/api';

// Until the fleet rollup arrives, and while no pipeline run has finished, the fleet tiles say so
// instead of showing a count or a pass rate of 0.
test('the fleet tiles show no count before the fleet rollup and no pass rate before a finished run', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('metrics backend not configured', { status: 503 })));
  const stats: Stats = {
    scope: '',
    total: 0,
    frontierSize: 0,
    blocked: 0,
    openWork: [],
    byKind: [],
    byStatus: [],
    errorBudgets: [],
    mttaSeconds: 0,
    mttrSeconds: 0,
    openIncidents: 0,
  };
  const tile = (name: string) => screen.getByText(name, { selector: 'dt' }).parentElement!;

  const { rerender } = render(<Dashboards stats={stats} />);
  expect(tile('Runners online')).toHaveTextContent(/^Runners online-fleet-wide$/);
  expect(tile('Pipeline pass')).toHaveTextContent('no runs');

  rerender(<Dashboards stats={stats} fleet={{ machines: [], queueDepth: 0, unhealthy: [], pipelines: { running: 2, passed: 0, failed: 0 } }} />);
  expect(tile('Runners online')).toHaveTextContent('0 of 0');
  expect(tile('Pipeline pass')).toHaveTextContent('no runs');
  await screen.findByText(/No metrics backend configured/);
});
