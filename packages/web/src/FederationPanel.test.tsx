import { defaultFederationLabels, type FederationRow, type FederationState, federationRows, readPanelRecord } from '@moabualruz/rice-ui-core/federation';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import fixture from '../../core/test/fixtures/federation-v1/panel-review-with-pending.json';
import { FederationPanel } from './FederationPanel';
import { a11yViolations } from './test/axe';

const states: FederationState[] = ['ok', 'stale', 'pending', 'unavailable', 'denied', 'unsupported-version'];
const rows: FederationRow[] = states.map((state) => ({
  key: state,
  kind: 'source',
  product: 'rice-review',
  label: state,
  state,
  count: state === 'ok' ? 0 : 'unknown',
  denominator: 'unknown',
  unit: 'reports',
}));
const panel = readPanelRecord(fixture, fixture.project);
const view = { rows: federationRows(panel, Date.parse(panel.sources[0].evaluatedAt)), noSibling: false, loading: false };

test('all states have accessible names and no unavailable source is shown as zero', () => {
  render(<FederationPanel view={{ rows, noSibling: false, loading: false }} />);
  expect(screen.getByRole('region', { name: 'Linked context' })).toBeInTheDocument();
  for (const state of states)
    expect(
      screen.getByRole('listitem', { name: `rice-review, ${state}, ${defaultFederationLabels.states[state]}, ${state === 'ok' ? '0' : 'Unknown'} of Unknown reports` }),
    ).toBeInTheDocument();
});

test('owner links have fresh owner authentication guidance and credential-free object context', () => {
  const onOpenOwner = vi.fn();
  const rendered = render(<FederationPanel view={view} onOpenOwner={onOpenOwner} />);
  const link = screen.getByRole('link', { name: 'Open report rpt-5521' });
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  expect(screen.getByText('Authenticate with the owning product')).toBeInTheDocument();
  fireEvent.click(link);
  expect(onOpenOwner).toHaveBeenCalledWith(
    expect.objectContaining({ authentication: 'owner', object: { kind: 'review.report', id: 'rpt-5521' }, project: fixture.project, version: '3' }),
  );
  rendered.rerender(<FederationPanel view={{ ...view, rows: view.rows.map((row) => ({ ...row, state: 'denied' })) }} onOpenOwner={onOpenOwner} />);
  expect(screen.queryByRole('link')).toBeNull();
});

test('a directly supplied view cannot render a credential-bearing owner link', () => {
  render(
    <FederationPanel view={{ ...view, rows: view.rows.map((row) => (row.link ? { ...row, link: { ...row.link, href: 'https://review.example.org/x?token=fixture' } } : row)) }} />,
  );
  expect(screen.queryByRole('link')).toBeNull();
});

test('loading and no sibling configured are explicit and product labels are replaceable', () => {
  const rendered = render(
    <FederationPanel
      view={{ rows: [], noSibling: true, loading: false }}
      labels={{ ...defaultFederationLabels, noSibling: 'Kein Geschwisterprodukt eingerichtet', empty: 'Keine Referenzen' }}
    />,
  );
  expect(screen.getByRole('status')).toHaveTextContent('Kein Geschwisterprodukt eingerichtet');
  expect(screen.getByText('Keine Referenzen')).toBeInTheDocument();
  rendered.rerender(<FederationPanel view={{ rows: [], noSibling: false, loading: true }} />);
  expect(screen.getByRole('status')).toHaveTextContent('Loading linked context');
});

test('all states and owner navigation have no isolated axe violations', async () => {
  render(<FederationPanel view={{ rows: [...rows, ...view.rows], noSibling: true, loading: false }} />);
  expect(await a11yViolations()).toEqual([]);
});
