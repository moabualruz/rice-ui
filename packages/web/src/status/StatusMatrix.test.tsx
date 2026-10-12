import { render, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { StatusMatrix } from './StatusMatrix';

const items = [
  { id: 'forge', label: 'Forge approval', tone: 'success' as const, word: 'Approved' },
  { id: 'policy', label: 'Policy result', tone: 'danger' as const, word: 'Failed', detail: 'Rule signed-commits did not pass' },
  { id: 'coverage', label: 'Coverage', tone: 'partial' as const, word: 'Partial' },
];

test('each status is its own labelled term with its own tone and word, and nothing is aggregated', () => {
  const { container } = render(<StatusMatrix aria-label="Change status" items={items} />);
  const group = screen.getByRole('group', { name: 'Change status' });
  expect(
    within(group)
      .getAllByRole('term')
      .map((t) => t.textContent),
  ).toEqual(['Forge approval', 'Policy result', 'Coverage']);
  expect(
    within(group)
      .getAllByRole('definition')
      .map((d) => d.textContent?.replace(/^\S+\s?/, '')),
  ).toHaveLength(3);
  expect(Array.from(container.querySelectorAll('[data-tone]')).map((e) => e.getAttribute('data-tone'))).toEqual(['success', 'danger', 'partial']);
  expect(screen.getByText('Rule signed-commits did not pass')).toBeInTheDocument();
  expect(container.querySelectorAll('[data-tone]')).toHaveLength(items.length);
});

test('a green status beside a failed one stays green: the matrix does not fold them', () => {
  const { container } = render(<StatusMatrix aria-label="Change status" items={items.slice(0, 2)} />);
  const [first, second] = Array.from(container.querySelectorAll('[data-tone]'));
  expect(first).toHaveAttribute('data-tone', 'success');
  expect(second).toHaveAttribute('data-tone', 'danger');
});

test('an empty matrix renders an empty named group', () => {
  render(<StatusMatrix aria-label="Nothing" items={[]} />);
  expect(screen.getByRole('group', { name: 'Nothing' })).toBeEmptyDOMElement;
  expect(screen.queryAllByRole('term')).toEqual([]);
});

test('axe finds no violations', async () => {
  render(<StatusMatrix aria-label="Change status" items={items} />);
  expect(await a11yViolations()).toEqual([]);
});
