import { render, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { EvidencePanel } from './EvidencePanel';

const read = [
  { id: 'r1', label: 'Build log', revision: 'a1b2c3d' },
  { id: 'r2', label: 'Test report', href: '#report' },
];

test('read evidence and relied-upon evidence are two named sections', () => {
  render(<EvidencePanel read={read} reliedOn={[read[1]]} />);
  const readSection = screen.getByRole('region', { name: 'Evidence read' });
  const reliedSection = screen.getByRole('region', { name: 'Evidence relied on' });
  expect(within(readSection).getAllByRole('listitem')).toHaveLength(2);
  expect(within(reliedSection).getAllByRole('listitem')).toHaveLength(1);
  expect(within(readSection).getByRole('link', { name: 'Test report' })).toHaveAttribute('href', '#report');
  expect(within(readSection).getByText('a1b2c3d')).toBeInTheDocument();
  expect(within(reliedSection).queryByText('Relied on, not read')).toBeNull();
});

test('evidence relied on but never read is flagged', () => {
  render(<EvidencePanel read={read} reliedOn={[{ id: 'x', label: 'Signed attestation' }]} />);
  expect(within(screen.getByRole('region', { name: 'Evidence relied on' })).getByText('Relied on, not read')).toBeInTheDocument();
});

test('empty lists say so', () => {
  render(<EvidencePanel read={[]} reliedOn={[]} />);
  expect(screen.getByText('Nothing was read')).toBeInTheDocument();
  expect(screen.getByText('Nothing was relied on')).toBeInTheDocument();
  expect(screen.queryAllByRole('list')).toEqual([]);
});

test('the heading level is a prop and two panels never share ids', () => {
  const { container } = render(
    <>
      <EvidencePanel read={read} reliedOn={[]} headingLevel={4} />
      <EvidencePanel read={read} reliedOn={[]} />
    </>,
  );
  expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(2);
  expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(2);
  const ids = Array.from(container.querySelectorAll('[id]')).map((e) => e.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test('a product replaces the words', () => {
  render(<EvidencePanel read={[]} reliedOn={[]} labels={{ read: 'Lu', nothingRead: 'Rien' }} />);
  expect(screen.getByRole('region', { name: 'Lu' })).toBeInTheDocument();
  expect(screen.getByText('Rien')).toBeInTheDocument();
});

test('axe finds no violations', async () => {
  render(<EvidencePanel read={read} reliedOn={[{ id: 'x', label: 'Signed attestation' }, read[0]]} />);
  expect(await a11yViolations()).toEqual([]);
});
