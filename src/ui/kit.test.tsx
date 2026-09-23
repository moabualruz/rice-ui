import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { IconSprite, Icon, kindIcon } from './Icon';
import { Badge, Button, Empty, Failed, Hints, IconButton, Legend, LegendItem, LegendTitle, Pri, Seg, Skeleton, Status, ViewHead, Who } from './kit';

test('the sprite carries every design symbol once and Icon draws one by id', () => {
  const { container } = render(
    <>
      <IconSprite />
      <Icon name="k-Issue" />
    </>,
  );
  for (const id of ['k-Issue', 'k-PullRequest', 'k-Machine', 's-ready', 's-blocked', 'i-chev', 'i-sun', 'i-moon', 'i-empty'])
    expect(container.querySelectorAll(`symbol#${id}`)).toHaveLength(1);
  expect(container.querySelector('svg[data-icon="k-Issue"] use')).toHaveAttribute('href', '#k-Issue');
});

test('a kind with no symbol of its own draws the Issue mark', () => {
  expect(kindIcon('ADR')).toBe('k-ADR');
  expect(kindIcon('Gizmo')).toBe('k-Issue');
});

test('buttons: variants render and fire; an icon button is named by its label', () => {
  const click = vi.fn();
  render(
    <>
      <Button variant="primary" onClick={click}>
        Grab
      </Button>
      <Button variant="ghost">Copy</Button>
      <Button variant="danger" small>
        Drop
      </Button>
      <IconButton icon="i-x" label="Close packet" onClick={click} />
    </>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Grab' }));
  fireEvent.click(screen.getByRole('button', { name: 'Close packet' }));
  expect(click).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('button', { name: 'Grab' })).toHaveAttribute('type', 'button');
});

test('Seg presses one option and reports the pick, with counts', () => {
  const pick = vi.fn();
  render(<Seg label="Filter by status" value="all" onChange={pick} options={[{ value: 'all', label: 'All', count: 5 }, { value: 'ready', label: 'Ready', count: 2 }]} />);
  const group = screen.getByRole('group', { name: 'Filter by status' });
  expect(group).toHaveTextContent('All 5Ready 2');
  expect(screen.getByRole('button', { name: 'All 5' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Ready 2' }));
  expect(pick).toHaveBeenCalledWith('ready');
});

test('Status is shape plus word; Pri, Badge and Who render their parts', () => {
  render(
    <>
      <Status tone="blocked" word="Blocked" />
      <Pri p="P0" />
      <Pri />
      <Badge icon="k-Issue">Issue</Badge>
      <Who name="mkh" />
      <Who name="claude (agent)" />
      <Who />
    </>,
  );
  const st = screen.getByText('Blocked');
  expect(st).toHaveAttribute('data-tone', 'blocked');
  expect(st.querySelector('use')).toHaveAttribute('href', '#s-blocked');
  expect(screen.getByText('P0')).toBeInTheDocument();
  // No priority is an explicit marker, not a blank: the item's source states none (ticket 68, J3).
  expect(screen.getByText('none')).toHaveAttribute('title', 'No priority: its source states none');
  expect(screen.getByText('Issue')).toBeInTheDocument();
  expect(screen.getByText('M')).toBeInTheDocument();
  expect(screen.getByText('C')).toBeInTheDocument();
  expect(screen.getByText('Unassigned')).toBeInTheDocument();
});

test('Status with a why shows the reason muted beside the mark, and both carry it as a tooltip', () => {
  render(<Status tone="blocked" word="Offline" why="listener down" />);
  const why = screen.getByText('listener down');
  expect(why).toHaveAttribute('title', 'Offline: listener down');
  expect(screen.getByText('Offline')).toHaveAttribute('title', 'Offline: listener down');
  expect(why.parentElement).toHaveTextContent('Offlinelistener down');
});

test('Empty, Failed and Skeleton are the designed empty, error and loading states', () => {
  const retry = vi.fn();
  render(
    <>
      <Empty title="Nothing matches these filters" action={<Button>Reset filters</Button>}>
        Widen the scope.
      </Empty>
      <Failed what="the frontier" error="Error: frontier request failed: 503" retry={retry} />
      <Skeleton rows={3} label="Loading rows" />
    </>,
  );
  expect(screen.getByText('Nothing matches these filters')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('Could not load the frontierfrontier request failed: 503');
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(retry).toHaveBeenCalled();
  expect(screen.getByRole('status', { name: 'Loading rows' }).children).toHaveLength(3);
});

test('ViewHead, Hints and Legend lay out the view chrome', () => {
  render(
    <>
      <ViewHead title="Ready frontier" sub="5 ready" actions={<Button>Grab</Button>} />
      <Hints items={[[['G'], 'grab next ready']]} />
      <Legend label="How to read the table">
        <LegendTitle>Status</LegendTitle>
        <LegendItem>Ready</LegendItem>
      </Legend>
    </>,
  );
  expect(screen.getByRole('heading', { level: 1, name: 'Ready frontier' })).toBeInTheDocument();
  expect(screen.getByLabelText('Keyboard shortcuts')).toHaveTextContent('G grab next ready');
  expect(screen.getByRole('group', { name: 'How to read the table' })).toHaveTextContent('StatusReady');
});
