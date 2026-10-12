import { createProductClient } from '@moabualruz/rice-ui-core';
import { scales, themes } from '@moabualruz/rice-ui-tokens';
import interUrl from '@moabualruz/rice-ui-tokens/fonts/inter-latin-wght-normal.woff2?url';
import '@moabualruz/rice-ui-tokens/themes.css';
import { ActionButton, columnHelper, DataTable, Dialog } from '@moabualruz/rice-ui-web';
import '@moabualruz/rice-ui-web/stylex.css';
import { createRoot } from 'react-dom/client';

type Run = { id: string; name: string; ms: number };
const rows: Run[] = [
  { id: 'a', name: 'build', ms: 420 },
  { id: 'b', name: 'lint', ms: 90 },
];
const h = columnHelper<Run>();
const columns = h.columns([h.accessor('name', { header: 'Name', sortFn: 'text' }), h.accessor('ms', { header: 'Duration (ms)' })]);

// Proof that all three packages resolve: the core client factory, the token tables and the font file URL.
const client = createProductClient({ baseUrl: 'http://localhost' });
const font = document.createElement('style');
font.textContent = `@font-face { font-family: "Inter Variable"; src: url(${interUrl}) format("woff2"); }`;
document.head.append(font);

createRoot(document.getElementById('root') as HTMLElement).render(
  <main
    style={{ padding: 16, display: 'grid', gap: 16 }}
    data-fixture={JSON.stringify({ client: typeof client.GET, themes: Object.keys(themes), scales: Object.keys(scales).length })}
  >
    <h1>Fixture</h1>
    <ActionButton>Save changes</ActionButton>
    <Dialog trigger={<ActionButton>Open dialog</ActionButton>} title="Delete the item" defaultOpen>
      This removes the item and its history. It cannot be undone.
    </Dialog>
    <DataTable aria-label="Pipeline runs" data={rows} columns={columns} getRowId={(r: Run) => r.id} />
  </main>,
);
