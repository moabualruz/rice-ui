type InventoryItem = { id: string; label: string };
const inventory: InventoryItem[] = [{ id: 'asset-1', label: 'Deferred asset' }];

export default function LazyRouteInventoryExample({ title = 'Inventory route' }: { title?: string }) {
  return (
    <main>
      <h2>{title}</h2>
      <ul>
        {inventory.map((item) => (
          <li key={item.id}>{item.label}</li>
        ))}
      </ul>
    </main>
  );
}
