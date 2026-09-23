import { render, screen, fireEvent } from '@testing-library/react';
import { expect, test } from 'vitest';

import { FleetStrip, type FleetCard } from './FleetStrip';

const cards: FleetCard[] = [
  { id: 'm1', label: 'mkh-pc' },
  { id: 'm2', label: 'hetzner' },
  { id: 'm3', label: 'laptop' },
  { id: 'q', label: 'runner-queues' },
  { id: 'p', label: 'pipelines' },
];

test('shows at most 2 cards and the page position', () => {
  render(<FleetStrip cards={cards} />);
  expect(screen.getByText('mkh-pc')).toBeInTheDocument();
  expect(screen.getByText('hetzner')).toBeInTheDocument();
  expect(screen.queryByText('laptop')).not.toBeInTheDocument();
  // 5 cards, 2 per page -> 3 pages.
  expect(screen.getByLabelText('Fleet page position')).toHaveTextContent('1 of 3');
});

test('next advances 2 at a time', () => {
  render(<FleetStrip cards={cards} />);
  fireEvent.click(screen.getByLabelText('Next fleet cards'));
  expect(screen.getByText('laptop')).toBeInTheDocument();
  expect(screen.getByText('runner-queues')).toBeInTheDocument();
  expect(screen.getByLabelText('Fleet page position')).toHaveTextContent('2 of 3');
});

test('wraps from last page back to first and vice versa', () => {
  render(<FleetStrip cards={cards} />);
  const prev = screen.getByLabelText('Previous fleet cards');
  // Before the first page wraps to the last (page 3 of 3): the lone 5th card.
  fireEvent.click(prev);
  expect(screen.getByLabelText('Fleet page position')).toHaveTextContent('3 of 3');
  expect(screen.getByText('pipelines')).toBeInTheDocument();
  // Past the last returns to the first.
  fireEvent.click(screen.getByLabelText('Next fleet cards'));
  expect(screen.getByLabelText('Fleet page position')).toHaveTextContent('1 of 3');
});

test('when the fleet shrinks under the current page, the pager clamps to the last page', () => {
  const { rerender } = render(<FleetStrip cards={cards} />);
  fireEvent.click(screen.getByLabelText('Previous fleet cards')); // page 3 of 3
  rerender(<FleetStrip cards={cards.slice(0, 2)} />);
  expect(screen.getByLabelText('Fleet page position')).toHaveTextContent('1 of 1');
  expect(screen.getByText('mkh-pc')).toBeInTheDocument();
});

test('links out to the configured status page and dashboards, by name', () => {
  render(<FleetStrip cards={cards} links={{ grafana: 'https://grafana.example', gatus: 'https://status.example' }} />);
  expect(screen.getByRole('link', { name: 'gatus' })).toHaveAttribute('href', 'https://status.example');
  expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['gatus', 'grafana']);
});

test('filters machines by contribution kind and by health, keeping the summary cards and resetting the pager', () => {
  const fleet: FleetCard[] = [
    { id: 'm1', label: 'mkh-pc', capabilities: ['ci-runner', 'compute'], healthy: true },
    { id: 'm2', label: 'hetzner', capabilities: ['compute'], healthy: true },
    { id: 'm3', label: 'laptop', capabilities: ['agent-execution'], healthy: false },
    { id: 'm4', label: 'nas', capabilities: ['ci-runner'], healthy: false },
    { id: 'q', label: 'runner-queues' },
    { id: 'p', label: 'pipelines' },
  ];
  render(<FleetStrip cards={fleet} />);
  const pos = screen.getByLabelText('Fleet page position');
  expect(pos).toHaveTextContent('1 of 3');
  fireEvent.click(screen.getByLabelText('Next fleet cards'));
  expect(pos).toHaveTextContent('2 of 3');

  fireEvent.change(screen.getByLabelText('Contribution'), { target: { value: 'ci-runner' } });
  // mkh-pc, nas, runner-queues, pipelines: 2 pages, back on the first.
  expect(pos).toHaveTextContent('1 of 2');
  expect(screen.getByText('mkh-pc')).toBeInTheDocument();
  expect(screen.getByText('nas')).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Health'), { target: { value: 'down' } });
  // nas, runner-queues, pipelines.
  expect(pos).toHaveTextContent('1 of 2');
  expect(screen.getByText('nas')).toBeInTheDocument();
  expect(screen.queryByText('mkh-pc')).toBeNull();
  expect(screen.getByRole('option', { name: 'agent-execution' })).toBeInTheDocument();
});

test('renders an empty state with no cards', () => {
  render(<FleetStrip cards={[]} />);
  expect(screen.getByText('No fleet cards.')).toBeInTheDocument();
});
