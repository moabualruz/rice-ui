import '@moabualruz/rice-ui-tokens/themes.css';
import '@moabualruz/rice-ui-web/stylex.css';
import { AppShell, columnHelper, DataTable, PageHeading } from '@moabualruz/rice-ui-web';
import { createRoot } from 'react-dom/client';
import { type Item, useItems } from '../../shared/useItems';

const helper = columnHelper<Item>();
const columns = helper.columns([helper.accessor('name', { header: 'Name', sortFn: 'text' })]);

function Product() {
  const { rows, live, error } = useItems(window.location.origin);
  return (
    <AppShell appName="Adoption reference" pageTitle="Items" topBar={<strong>Product-owned inventory</strong>} rail={<a href="#items">Items</a>}>
      <section id="items" style={{ padding: 16 }}>
        <PageHeading>Items</PageHeading>
        <p role="status">{`Live: ${live}`}</p>
        {error && <p role="alert">{error}</p>}
        <DataTable aria-label="Product items" data={rows} columns={columns} getRowId={(row: Item) => row.id} />
      </section>
    </AppShell>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(<Product />);
