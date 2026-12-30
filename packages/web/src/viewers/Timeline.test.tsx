import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { Timeline } from './Timeline';

const events = [
  { id: 'a', at: '2026-10-12T10:05:09Z', title: 'Claimed', actor: { name: 'agent-7', kind: 'agent' }, source: 'claims log', status: 'active', tone: 'info' as const },
  {
    id: 'b',
    at: '2026-10-13T08:00:00Z',
    title: 'Revision 4 saved',
    detail: 'Changed the acceptance list',
    links: [
      { label: 'Open diff', href: '#diff-f0-R1' },
      { label: 'Open lineage', target: 'lineage:4' },
    ],
  },
  { id: 'c', at: null, title: 'Imported without a time' },
];

test('events are grouped under day headings, newest day first, with an unrecorded time last', () => {
  render(<Timeline label="Claim history" events={events} />);
  expect(screen.getByRole('region', { name: 'Claim history' })).toBeInTheDocument();
  expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['2026-10-13', '2026-10-12', 'Time not recorded']);
  expect(screen.getAllByRole('list')).toHaveLength(3);
  expect(screen.getByText('time not recorded')).toBeInTheDocument();
});

test('an event shows its time, who did it, where it came from and its status in words', () => {
  render(<Timeline label="Claim history" events={events} />);
  const item = screen.getByText('Claimed').closest('li') as HTMLElement;
  expect(within(item).getByText('10:05:09')).toHaveAttribute('datetime', '2026-10-12T10:05:09.000Z');
  expect(item).toHaveTextContent('by agent-7 (agent)');
  expect(item).toHaveTextContent('from claims log');
  expect(item).toHaveTextContent('active');
});

test('a link with an href is an anchor; a link with a target calls onOpen with the event', async () => {
  const onOpen = vi.fn();
  render(<Timeline label="History" events={events} onOpen={onOpen} />);
  expect(screen.getByRole('link', { name: 'Open diff' })).toHaveAttribute('href', '#diff-f0-R1');
  await userEvent.click(screen.getByRole('button', { name: 'Open lineage' }));
  expect(onOpen).toHaveBeenCalledWith({ label: 'Open lineage', target: 'lineage:4' }, expect.objectContaining({ id: 'b' }));
});

test('a time zone moves the day, and oldest first reverses the order', () => {
  const { rerender } = render(<Timeline label="History" events={[{ id: 'x', at: '2026-10-12T23:30:00Z', title: 'Late' }]} timeZone="Asia/Tokyo" />);
  expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('2026-10-13');
  rerender(<Timeline label="History" events={events.slice(0, 2)} order="oldest" />);
  expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['2026-10-12', '2026-10-13']);
});

test('the list is bounded and Show more reveals the rest; an empty history says so', async () => {
  const many = Array.from({ length: 25 }, (_, i) => ({ id: `e${i}`, at: Date.UTC(2026, 9, 12, 0, 0, i), title: `event ${i}` }));
  const { rerender } = render(<Timeline label="History" events={many} limit={10} />);
  expect(screen.getAllByRole('listitem')).toHaveLength(10);
  await userEvent.click(screen.getByRole('button', { name: 'Show 10 more' }));
  expect(screen.getAllByRole('listitem')).toHaveLength(20);
  await userEvent.click(screen.getByRole('button', { name: 'Show 5 more' }));
  expect(screen.getAllByRole('listitem')).toHaveLength(25);
  expect(screen.queryByRole('button', { name: /Show/ })).toBeNull();
  rerender(<Timeline label="History" events={[]} />);
  expect(screen.getByRole('status')).toHaveTextContent('No events');
});

test('a changed limit applies to the pages already open, and a limit below 1 is the default', async () => {
  const many = Array.from({ length: 250 }, (_, i) => ({ id: `e${i}`, at: Date.UTC(2026, 9, 12, 0, 0, i), title: `event ${i}` }));
  const { rerender } = render(<Timeline label="History" events={many} limit={10} />);
  await userEvent.click(screen.getByRole('button', { name: 'Show 10 more' }));
  rerender(<Timeline label="History" events={many} limit={30} />);
  expect(screen.getAllByRole('listitem')).toHaveLength(60);
  for (const limit of [0, -5, Number.NaN]) {
    rerender(<Timeline key={limit} label="History" events={many} limit={limit} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(200);
    expect(screen.getByRole('button', { name: 'Show 50 more' })).toBeInTheDocument();
  }
});

test('hostile text is shown as text with visible markers', () => {
  const { container } = render(
    <Timeline label="History" events={[{ id: 'h', at: 1000, title: '<script>alert(1)</script>\u202etxt', detail: '<img src=x onerror=alert(1)>', actor: { name: 'a\u0000b' } }]} />,
  );
  expect(container.querySelector('script, img')).toBeNull();
  expect(container.textContent).toContain('<script>alert(1)</script><U+202E>txt');
  expect(container.textContent).toContain('a<U+0000>b');
});

test('axe finds no violations', async () => {
  render(<Timeline label="Claim history" events={events} />);
  expect(await a11yViolations()).toEqual([]);
});
