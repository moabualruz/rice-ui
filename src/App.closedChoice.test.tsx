import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import App from './App';
import { getKind } from './lib/api';
import type { Item, WatchMessage } from './lib/api';
import { pathOf } from './test/fetch';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); history.replaceState(null, '', '/'); });

test.each(['closed', 'open'])('the same %s Issue packet refreshes authorized Person choices once and preserves its assignment draft', async (visibility) => {
  localStorage.setItem('rice.scope', '');
  history.replaceState(null, '', '/#/Issue');
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} }));
  class Stream {
    static opened: Stream[] = [];
    readyState = 1;
    onopen: ((event: Event) => void) | null = null;
    onerror: ((event: Event) => void) | null = null;
    onmessage: ((event: MessageEvent) => void) | null = null;
    constructor() { Stream.opened.push(this); }
    close() { this.readyState = 2; }
  }
  vi.stubGlobal('EventSource', Stream);
  const work: Item = { id: 'issue/choice', kind: 'Issue', title: 'Choice work', status: 'open', blockedBy: 0, unblocks: 0 };
  let personTitle = 'Candidate before';
  // These finite responses represent one authorized caller. The hidden tenant's Person is never
  // returned and its event is withheld; backend authorization needs a separate native proof.
  const hiddenPerson = { id: 'person/hidden', title: 'Hidden tenant candidate' };
  const urls: string[] = [];
  const personBodies: Item[][] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = pathOf(input); urls.push(url);
    const reply = (body: unknown) => new Response(JSON.stringify(body));
    if (url === '/api/whoami') return reply({ authenticated: true, mode: 'team', via: 'proxy', person: 'person/member', title: 'Member', memberships: [{ scope: 'tenant/visible', title: 'Visible tenant', kind: 'Tenant', role: 'member' }] });
    if (url.startsWith('/api/config')) return reply({ mode: 'team', isolation: 'shared', sources: [] });
    if (url.startsWith('/api/order')) {
      const kind = new URLSearchParams(url.split('?')[1]).get('kind');
      const ordered: Item[] = kind === 'Issue' ? [work] : kind === 'Person' ? [{ id: 'person/candidate', kind: 'Person', title: personTitle, status: 'active', blockedBy: 0, unblocks: 0 }] : [];
      if (kind === 'Person') personBodies.push(ordered);
      return reply({ ordered, cyclic: [] });
    }
    if (url.startsWith('/api/context/')) return reply({ item: work, blockers: [], related: [], links: [], gather: [], steps: [] });
    if (url.startsWith('/api/events')) return reply({ events: [] });
    if (url.startsWith('/api/similar')) return reply({ items: [] });
    if (url.startsWith('/api/stats')) return reply({ scope: '', total: 1, frontierSize: 1, blocked: 0, openWork: [{ label: 'Issue', n: 1 }], byScope: [], byKind: [], byStatus: [], staleSources: [] });
    if (url === '/api/fleet') return reply({ machines: [], queueDepth: 0, unhealthy: [], pipelines: { running: 0, passed: 0, failed: 0 } });
    if (url === '/api/sources') return reply({ sources: [] });
    return reply({ items: [] });
  }));
  const settle = async () => {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 275)); });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 100)); });
  };
  const emit = (message: WatchMessage) => act(() => Stream.opened[0]?.onmessage?.(new MessageEvent('message', { data: JSON.stringify(message) })));
  const options = () => [...document.querySelectorAll<HTMLOptionElement>('#act-assignees option')].map((option) => option.value);
  const peopleReads = () => urls.filter((url) => /^\/api\/order\?kind=(Person|Team)(?:&|$)/.test(url)).length;
  render(<App />);
  await screen.findByLabelText('Item fields');
  expect(Stream.opened).toHaveLength(1);
  act(() => Stream.opened[0]?.onopen?.(new Event('open')));
  emit({ schemaVersion: 1, cursor: 0, id: 0, kind: 'bootstrap', ts: '2026-10-01T00:00:00Z', summary: '', nodes: [], nodeCount: 0 });
  await settle();
  const clickWork = () => fireEvent.click(within(screen.getByRole('main')).getByText('Choice work'));
  clickWork();
  const packet = screen.getByRole('complementary', { name: 'Context packet' });
  const edit = within(packet).getByText('Edit');
  const details = edit.closest('details');
  if (!details?.open) fireEvent.click(edit);
  const assignee = within(packet).getByLabelText('Assignee');
  await waitFor(() => expect(options()).toEqual(['Candidate before']));
  fireEvent.change(assignee, { target: { value: 'Unsubmitted assignment intent' } });
  if (visibility === 'closed') {
    fireEvent.click(within(packet).getByRole('button', { name: /^Close packet$/ }));
    expect(packet).toHaveAttribute('inert');
    expect(screen.queryByRole('button', { name: 'Close packet overlay' })).not.toBeInTheDocument();
  }
  await settle();
  const documentBefore = document;
  const readsBefore = urls.length;
  const choicesBefore = peopleReads();
  // No delivered hidden frame and an unrelated telemetry frame must leave choices and reads idle.
  hiddenPerson.title = 'Hidden tenant renamed';
  emit({ schemaVersion: 1, cursor: 1, id: 1, kind: 'stats_snapshot', ts: '2026-10-01T00:00:01Z', summary: '', nodes: [], nodeCount: 0 });
  await settle();
  expect(urls).toHaveLength(readsBefore);
  expect(peopleReads()).toBe(choicesBefore);
  expect(options()).toEqual(['Candidate before']);
  expect(packet).not.toHaveTextContent(hiddenPerson.id);
  expect(packet).not.toHaveTextContent(hiddenPerson.title);
  // A second writer changes the authoritative visible choice outside the selected packet's refs.
  personTitle = 'Candidate after';
  const authoritative = await getKind('Person');
  expect(authoritative.map((person) => person.title)).toEqual(['Candidate after']);
  const readsAtEvent = peopleReads();
  emit({ schemaVersion: 1, cursor: 2, id: 2, kind: 'title_update', ts: '2026-10-01T00:00:02Z', summary: 'title updated', nodes: ['person/candidate'], nodeCount: 1 });
  await settle();
  if (visibility === 'closed') clickWork();
  expect(packet).not.toHaveAttribute('inert');
  expect(assignee).toHaveValue('Unsubmitted assignment intent');
  expect(document).toBe(documentBefore);
  expect(location.hash).toBe('#/Issue');
  expect(Stream.opened).toHaveLength(1);
  expect(Stream.opened[0]?.readyState).toBe(1);
  console.info('closed choice observation', { authoritative: authoritative.map((person) => person.title), rendered: options(), peopleReadsAfterEvent: peopleReads() - readsAtEvent, urlsAfterEvent: urls.slice(readsBefore) });
  await waitFor(() => expect(options()).toEqual(['Candidate after']), { timeout: 2000 });
  expect(personBodies.at(-1)?.[0]?.title).toBe('Candidate after');
  expect(peopleReads() - readsAtEvent).toBe(2);
  const settledReads = urls.length;
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 1100)); });
  expect(urls).toHaveLength(settledReads);
});
