import { createProductClient, subscribe } from '@moabualruz/rice-ui-core';
import { useEffect, useState } from 'react';
import type { paths } from './paths';

export type Item = paths['/api/v1/items']['get']['responses'][200]['content']['application/json']['items'][number];

export function useItems(baseUrl: string, streamingFetch?: typeof fetch) {
  const [rows, setRows] = useState<Item[]>([]);
  const [live, setLive] = useState('connecting');
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const client = createProductClient<paths>({ baseUrl });
    let requested = 0;
    const load = async () => {
      const request = ++requested;
      try {
        const result = await client.GET('/api/v1/items', {
          signal: controller.signal,
        });
        if (controller.signal.aborted || request !== requested) return;
        if (result.data) {
          setRows(result.data.items);
          setError('');
        } else setError('Product request failed');
      } catch {
        if (!controller.signal.aborted && request === requested) setError('Product request failed');
      }
    };
    void load();
    const stream = subscribe(`${baseUrl}/api/v1/events`, {
      signal: controller.signal,
      fetch: streamingFetch,
      onEvent: () => load(),
      onStateChange: (state) => {
        setLive(state);
        if (state === 'open') void load();
      },
    });
    return () => {
      controller.abort();
      stream.close();
    };
  }, [baseUrl, streamingFetch]);
  return { rows, live, error };
}
