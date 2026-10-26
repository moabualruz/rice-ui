import { createProductClient, type LiveOptions, type SseEvent, subscribe, useLive } from '@moabualruz/rice-ui-core';

// Type-level use of the published declarations: a typed path map, the subscriber options and the hook signature.
type Paths = { '/api/v1/items': { get: { responses: { 200: { content: { 'application/json': { items: string[] } } } } } } };
export const client = createProductClient<Paths>({ baseUrl: 'http://localhost' });
export const handler = (event: SseEvent): void => {
  void event.data.length;
};
export const start = (options: LiveOptions) => useLive(() => undefined, [], options);
export const open = () => subscribe('http://localhost/api/v1/events', { onEvent: handler });
