import { useEffect, useState } from 'react';

type InventoryResponse = { items: { id: string; label: string }[] };
type ErrorMessage = (status?: number) => string;
const defaultErrorMessage: ErrorMessage = (status) => (status === undefined ? 'Inventory request failed' : `Inventory request failed: ${status}`);

export default function LazyRouteInventoryExample({ title = 'Inventory route', errorMessage = defaultErrorMessage }: { title?: string; errorMessage?: ErrorMessage }) {
  const [items, setItems] = useState<InventoryResponse['items']>([]);
  const [error, setError] = useState<string>();
  useEffect(() => {
    let active = true;
    void fetch('/api/lazy-route-data')
      .then((response) => {
        if (!response.ok) {
          if (active) setError(errorMessage(response.status));
          return undefined;
        }
        return response.json() as Promise<InventoryResponse>;
      })
      .then((data) => {
        if (active && data) setItems(data.items);
      })
      .catch(() => {
        if (active) setError(errorMessage());
      });
    return () => {
      active = false;
    };
  }, [errorMessage]);
  return (
    <main>
      <h2>{title}</h2>
      {error ? <p role="alert">{error}</p> : null}
      <ul>
        {items.map((item) => (
          <li key={item.id}>{item.label}</li>
        ))}
      </ul>
    </main>
  );
}
