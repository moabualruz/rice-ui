import { render, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { accessibleText } from '../test/text';
import { IntegrationTile, type IntegrationTileProps } from './IntegrationTile';

const NOW = Date.UTC(2026, 9, 12, 14, 0, 0);
const MIN = 60_000;
const props: IntegrationTileProps = {
  product: 'Gateway',
  version: '1.4.2',
  scope: 'read: work, evidence',
  permissionEpoch: 12,
  pendingDeliveries: 3,
  freshness: { now: NOW, budgetMs: 5 * MIN, observedAt: NOW - MIN },
};
const fields = () => Object.fromEntries(screen.getAllByRole('term').map((t) => [accessibleText(t), accessibleText(t.nextElementSibling)]));

test('the tile shows product, version, scope, permission epoch, pending deliveries and the observation', () => {
  render(<IntegrationTile {...props} />);
  expect(screen.getByRole('group', { name: 'Gateway' })).toBeInTheDocument();
  expect(fields()).toMatchObject({
    Version: '1.4.2',
    Scope: 'read: work, evidence',
    'Permission epoch': '12',
    'Pending deliveries': '3',
  });
  expect(fields().Observed).toMatch(/^Fresh, observed 1 minute ago, 2026-10-12 13:59:00 UTC/);
});

test('zero pending deliveries is shown only when the source said zero', () => {
  const { rerender } = render(<IntegrationTile {...props} pendingDeliveries={0} />);
  expect(fields()['Pending deliveries']).toBe('0');
  rerender(<IntegrationTile {...props} pendingDeliveries={null} />);
  expect(fields()['Pending deliveries']).toBe('Not reported');
});

test('every field that was not reported is unknown, not blank', () => {
  render(<IntegrationTile {...props} version={null} scope={null} permissionEpoch={null} pendingDeliveries={null} freshness={{ ...props.freshness, observedAt: null }} />);
  const f = fields();
  expect([f.Version, f.Scope, f['Permission epoch'], f['Pending deliveries']]).toEqual(['Not reported', 'Not reported', 'Not reported', 'Not reported']);
  expect(f.Observed).toMatch(/^Unknown, never observed/);
});

test('a denied or unavailable source makes the observation unknown', () => {
  const { rerender } = render(<IntegrationTile {...props} state="denied" />);
  expect(fields().Observed).toMatch(/^Unknown, observed 1 minute ago/);
  rerender(<IntegrationTile {...props} state="unavailable" />);
  expect(fields().Observed).toMatch(/^Unknown, observed 1 minute ago/);
});

test('an own freshness state wins over the tile state', () => {
  render(<IntegrationTile {...props} state="denied" freshness={{ ...props.freshness, state: 'partial' }} />);
  expect(within(screen.getByRole('group', { name: 'Gateway' })).getByText(/^Partial, observed/)).toBeInTheDocument();
});

test('a product replaces the words', () => {
  render(<IntegrationTile {...props} version={null} labels={{ version: 'Edition', notReported: 'Inconnu' }} />);
  expect(fields().Edition).toBe('Inconnu');
});

test('axe finds no violations', async () => {
  render(<IntegrationTile {...props} version={null} />);
  expect(await a11yViolations()).toEqual([]);
});
