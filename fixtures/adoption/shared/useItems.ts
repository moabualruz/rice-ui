import { createProductClient, subscribe } from '@moabualruz/rice-ui-core';
import { useEffect, useState } from 'react';
import type { paths } from './paths';

export type Item = paths['/api/v1/items']['get']['responses'][200]['content']['application/json'][number];

export function useItems(baseUrl: string, streamingFetch?: typeof fetch) {
  const [rows, setRows] = useState<Item[]>([]);
  const [live, setLive] = useState('connecting');
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const client = createProductClient<paths>({ baseUrl });
    const load = async () => {
      try {
        const result = await client.GET('/api/v1/items', {
          signal: controller.signal,
        });
        if (result.data) setRows(result.data);
        else if (!controller.signal.aborted) setError('Product request failed');
      } catch {
        if (!controller.signal.aborted) setError('Product request failed');
      }
    };
    void load();
    const stream = subscribe(`${baseUrl}/api/v1/events`, {
      signal: controller.signal,
      fetch: streamingFetch,
      onEvent: () => load(),
      onStateChange: setLive,
    });
    return () => {
      controller.abort();
      stream.close();
    };
  }, [baseUrl, streamingFetch]);
  return { rows, live, error };
}
