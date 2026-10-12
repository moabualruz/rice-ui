import {
  Attribution,
  Badge,
  Button,
  DataList,
  Dialog,
  EvidencePanel,
  FreshnessBadge,
  IntegrationTile,
  LineChart,
  listColumnHelper,
  MetricTile,
  RatioBar,
  StatusMatrix,
  useTheme,
} from '@moabualruz/rice-ui-native';
import { type ReactElement, useState } from 'react';
import { Text, View } from 'react-native';

import meta from './meta.json';

type Run = { id: string; name: string; ms: number };
const rows: Run[] = [
  { id: 'a', name: 'build', ms: 420 },
  { id: 'b', name: 'lint', ms: 90 },
  { id: 'c', name: 'deploy', ms: 1300 },
  { id: 'd', name: 'test', ms: 2210 },
];
const h = listColumnHelper<Run>();
const columns = h.columns([h.accessor('name', { header: 'Name', sortFn: 'text' }), h.accessor('ms', { header: 'ms' })]);

function Confirm({ role, title, body }: { role: 'dialog' | 'alertdialog'; title: string; body: string }) {
  const [open, setOpen] = useState(true);
  return (
    <View>
      <Button onPress={() => setOpen(true)}>Show dialog</Button>
      <Dialog
        visible={open}
        role={role}
        title={title}
        onRequestClose={() => setOpen(false)}
        actions={
          <>
            <Button onPress={() => setOpen(false)}>Cancel</Button>
            <Button variant="danger" onPress={() => setOpen(false)}>
              Confirm
            </Button>
          </>
        }
      >
        {body}
      </Dialog>
    </View>
  );
}

function Tokens() {
  const t = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: t.fg }}>{`Token bg ${t.bg}`}</Text>
      <Text style={{ color: t.fg }}>{`Token accent ${t.accent}`}</Text>
    </View>
  );
}

// A fixed clock keeps the status components' text the same on every run.
const NOW = Date.UTC(2026, 9, 12, 14, 0, 0);
const MIN = 60_000;
const freshAt = (ago: number) => ({ now: NOW, budgetMs: 5 * MIN, observedAt: NOW - ago });

// One renderer per case of meta.json, under the same keys.
export const CASES: Record<string, Record<string, () => ReactElement>> = {
  Attribution: {
    default: () => <Attribution owner={{ name: 'Mo', kind: 'human' }} delegate={{ name: 'build-agent-7', kind: 'agent' }} />,
  },
  Badge: {
    tones: () => (
      <View style={{ gap: 8 }}>
        <Badge tone="success">Healthy</Badge>
        <Badge tone="warn">Needs attention</Badge>
        <Badge tone="danger">Failed</Badge>
        <Badge tone="neutral">Idle</Badge>
      </View>
    ),
  },
  Button: {
    default: () => <Button>Save changes</Button>,
    primary: () => <Button variant="primary">Create run</Button>,
    ghost: () => <Button variant="ghost">Skip for now</Button>,
    danger: () => <Button variant="danger">Delete run</Button>,
    disabled: () => <Button disabled>Not available</Button>,
  },
  DataList: {
    default: () => (
      <View style={{ height: 240 }}>
        <DataList accessibilityLabel="Pipeline runs" data={rows} columns={columns} getRowId={(r) => r.id} />
      </View>
    ),
    sorted: () => (
      <View style={{ height: 240 }}>
        <DataList accessibilityLabel="Pipeline runs" data={rows} columns={columns} getRowId={(r) => r.id} initialSorting={[{ id: 'ms', desc: true }]} />
      </View>
    ),
    empty: () => (
      <View style={{ height: 160 }}>
        <DataList accessibilityLabel="Pipeline runs" data={[]} columns={columns} getRowId={(r: Run) => r.id} emptyLabel="No runs yet" />
      </View>
    ),
  },
  Dialog: {
    open: () => <Confirm role="dialog" title="Delete the item" body="This removes the item and its history." />,
    alert: () => <Confirm role="alertdialog" title="Discard the draft" body="Unsaved changes are lost." />,
  },
  EvidencePanel: {
    default: () => (
      <EvidencePanel
        read={[
          { id: 'r1', label: 'Build log', revision: 'a1b2c3d' },
          { id: 'r2', label: 'Test report' },
        ]}
        reliedOn={[
          { id: 'r2', label: 'Test report' },
          { id: 'x', label: 'Signed attestation' },
        ]}
      />
    ),
  },
  FreshnessBadge: {
    fresh: () => <FreshnessBadge {...freshAt(2 * MIN)} />,
    stale: () => <FreshnessBadge {...freshAt(3 * 3_600_000)} />,
  },
  IntegrationTile: {
    default: () => <IntegrationTile product="Gateway" version="1.4.2" scope="read: work, evidence" permissionEpoch={12} pendingDeliveries={3} freshness={freshAt(MIN)} />,
  },
  LineChart: {
    line: () => (
      <LineChart accessibilityLabel="Build time fell from 9 to 3 minutes over 5 days" values={[9, 7, 6, 4, 3]} labels={['Mon', 'Tue', 'Wed', 'Thu', 'Fri']} width={320} />
    ),
  },
  MetricTile: {
    default: () => <MetricTile label="Runners online" value={7} denominator={10} freshness={freshAt(MIN)} />,
    unavailable: () => <MetricTile label="Runners online" value={0} state="unavailable" freshness={freshAt(MIN)} />,
  },
  RatioBar: {
    partial: () => <RatioBar label="Checks passed" ratio={{ numerator: 5, denominator: 10, unknown: 3 }} />,
  },
  StatusMatrix: {
    default: () => (
      <StatusMatrix
        accessibilityLabel="Change status"
        items={[
          { id: 'completeness', label: 'Completeness', tone: 'success', word: 'Complete' },
          { id: 'policy', label: 'Policy result', tone: 'danger', word: 'Failed' },
          { id: 'advisory', label: 'Advisory', tone: 'warn', word: 'Review suggested' },
        ]}
      />
    ),
  },
  ThemeProvider: {
    tokens: () => <Tokens />,
  },
};

export const CASE_META: Record<string, Record<string, { expect?: string[]; labels?: string[] }>> = meta;
