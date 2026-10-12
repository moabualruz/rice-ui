import { render, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { SearchResults } from './SearchResults';

const results = [
  { id: '1', title: 'Build pipeline', href: '/runs/1', snippet: 'matched in the job name', source: 'gateway', scope: 'main' },
  { id: '2', title: 'Lint report', source: 'index' },
];

test('it names the scope, the observed count, the coverage and each result with its source', () => {
  render(<SearchResults aria-label="Search results" results={results} scope="Project Alpha" total={{ state: 'observed', value: 2 }} coverage={{ answered: 5, total: 5 }} />);
  const region = screen.getByRole('region', { name: 'Search results' });
  expect(region).toHaveTextContent('Searched in Project Alpha');
  expect(region).toHaveTextContent('2 results');
  expect(region).toHaveTextContent('Covers 5 of 5 (100%)');
  expect(screen.queryByRole('status')).toBeNull();
  const items = within(region).getAllByRole('listitem');
  expect(items).toHaveLength(2);
  expect(within(items[0]).getByRole('link', { name: 'Build pipeline' })).toHaveAttribute('href', '/runs/1');
  expect(items[0]).toHaveTextContent('Source: gateway');
  expect(items[1]).toHaveTextContent('Lint report');
});

test('an unknown total is worded as unknown and a partial answer shows the banner naming the missing sources', () => {
  render(
    <SearchResults
      aria-label="Search results"
      results={results}
      scope="all projects"
      total={{ state: 'unavailable' }}
      coverage={{ answered: 3, total: 5, missing: ['billing', 'gateway'] }}
    />,
  );
  const region = screen.getByRole('region', { name: 'Search results' });
  expect(region).toHaveTextContent('Unknown');
  expect(region).not.toHaveTextContent('0 results');
  expect(screen.getByRole('status')).toHaveTextContent('Not answered: billing, gateway');
});

test('no results over full coverage is a plain none; over a partial answer it says nothing was found only in the sources that answered', () => {
  const { rerender } = render(
    <SearchResults aria-label="Search results" results={[]} scope="Project Alpha" total={{ state: 'observed', value: 0 }} coverage={{ answered: 2, total: 2 }} />,
  );
  expect(screen.getByText('No results')).toBeInTheDocument();
  rerender(
    <SearchResults
      aria-label="Search results"
      results={[]}
      scope="Project Alpha"
      total={{ state: 'observed', value: 0 }}
      coverage={{ answered: 1, total: 2, missing: ['index'] }}
    />,
  );
  expect(screen.getByText('No results in the sources that answered')).toBeInTheDocument();
  expect(screen.queryByText('No results')).toBeNull();
});

test('axe finds no violations', async () => {
  render(<SearchResults aria-label="Search results" results={results} scope="Project Alpha" total={{ state: 'unavailable' }} coverage={{ answered: 1, total: 2 }} />);
  expect(await a11yViolations()).toEqual([]);
});
