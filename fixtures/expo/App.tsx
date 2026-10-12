import { Button, DataList, Dialog, LineChart, listColumnHelper, ThemeProvider } from '@moabualruz/rice-ui-native';
import { useState } from 'react';
import { View } from 'react-native';

type Run = { id: string; name: string; ms: number };
const rows: Run[] = [
  { id: 'a', name: 'build', ms: 420 },
  { id: 'b', name: 'lint', ms: 90 },
];
const h = listColumnHelper<Run>();
const columns = h.columns([h.accessor('name', { header: 'Name', sortFn: 'text' }), h.accessor('ms', { header: 'ms' })]);

export default function App() {
  const [open, setOpen] = useState(false);
  return (
    <ThemeProvider theme="observatory" mode="dark">
      <View style={{ flex: 1, padding: 16, gap: 16 }}>
        <Button variant="primary" onPress={() => setOpen(true)}>
          Open dialog
        </Button>
        <LineChart accessibilityLabel="Build time fell from 9 to 3 minutes" values={[9, 7, 6, 4, 3]} labels={['Mon', 'Tue', 'Wed', 'Thu', 'Fri']} width={300} />
        <View style={{ height: 200 }}>
          <DataList accessibilityLabel="Runs" data={rows} columns={columns} getRowId={(r) => r.id} />
        </View>
        <Dialog visible={open} title="Delete the item" onRequestClose={() => setOpen(false)} actions={<Button onPress={() => setOpen(false)}>Cancel</Button>}>
          This removes the item and its history.
        </Dialog>
      </View>
    </ThemeProvider>
  );
}
