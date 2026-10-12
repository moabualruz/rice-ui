import { Button, DataList, Dialog, LineChart, listColumnHelper, useTheme } from '@moabualruz/rice-ui-native';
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

// One renderer per case of meta.json, under the same keys.
export const CASES: Record<string, Record<string, () => ReactElement>> = {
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
  LineChart: {
    line: () => (
      <LineChart accessibilityLabel="Build time fell from 9 to 3 minutes over 5 days" values={[9, 7, 6, 4, 3]} labels={['Mon', 'Tue', 'Wed', 'Thu', 'Fri']} width={320} />
    ),
  },
  ThemeProvider: {
    tokens: () => <Tokens />,
  },
};

export const CASE_META: Record<string, Record<string, { expect: string[]; labels?: string[] }>> = meta;
