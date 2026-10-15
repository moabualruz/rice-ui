import { toneGlyph } from '@moabualruz/rice-ui-tokens/tones';
import { render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '../theme';
import { Attribution } from './Attribution';
import { Badge } from './Badge';
import { EvidencePanel } from './EvidencePanel';
import { FreshnessBadge } from './FreshnessBadge';
import { IntegrationTile } from './IntegrationTile';
import { MetricTile } from './MetricTile';
import { RatioBar } from './RatioBar';
import { StatusMatrix } from './StatusMatrix';

const NOW = Date.UTC(2026, 9, 12, 14, 0, 0);
const MIN = 60_000;
const base = { now: NOW, budgetMs: 5 * MIN };
// The drawing is hidden from assistive technology on purpose, so its parts are queried with includeHiddenElements.
const hidden = { includeHiddenElements: true };
const fresh = { ...base, observedAt: NOW - MIN };

describe('Badge', () => {
  test.each(['success', 'info', 'warn', 'danger', 'neutral', 'stale', 'unknown', 'partial'] as const)(
    'the %s tone draws its own glyph and is named by its word only',
    async (tone) => {
      await render(<Badge tone={tone}>Word</Badge>);
      expect(screen.getByLabelText('Word')).toBeOnTheScreen();
      expect(screen.getByTestId(`badge-${tone}`)).toBeOnTheScreen();
      expect(screen.getByText('Word')).toBeOnTheScreen();
    },
  );

  test('without a tone there is no glyph, and non-text children take an explicit label', async () => {
    await render(
      <>
        <Badge>Plain</Badge>
        <Badge tone="info" accessibilityLabel="Named">
          {42}
        </Badge>
      </>,
    );
    expect(screen.getByTestId('badge')).toBeOnTheScreen();
    expect(screen.getByLabelText('Named')).toBeOnTheScreen();
  });

  test('every tone has a distinct glyph, drawn but hidden from assistive technology', async () => {
    const tones = ['success', 'info', 'warn', 'danger', 'neutral', 'stale', 'unknown', 'partial'] as const;
    await render(
      <ThemeProvider theme="terminal" mode="light">
        {tones.map((tone) => (
          <Badge key={tone} tone={tone}>
            {tone}
          </Badge>
        ))}
      </ThemeProvider>,
    );
    const glyphs = tones.map((tone) => toneGlyph[tone].glyph);
    expect(new Set(glyphs).size).toBe(tones.length);
    for (const glyph of glyphs) {
      expect(screen.getByText(glyph, hidden)).toBeOnTheScreen();
      expect(screen.queryByText(glyph)).toBeNull();
    }
  });
});

describe('FreshnessBadge', () => {
  test.each([
    ['fresh', { ...fresh, observedAt: NOW - 2 * MIN }, 'Fresh, observed 2 minutes ago, 2026-10-12 13:58:00 UTC, budget 5 minutes', 'fresh'],
    ['stale', { ...base, observedAt: NOW - 3 * 3_600_000 }, 'Stale, observed 3 hours ago, 2026-10-12 11:00:00 UTC, budget 5 minutes', 'stale'],
    ['unknown', { ...base, observedAt: null }, 'Unknown, never observed, budget 5 minutes', 'unknown'],
    ['partial', { ...fresh, state: 'partial' as const }, 'Partial, observed 1 minute ago, 2026-10-12 13:59:00 UTC, budget 5 minutes', 'partial'],
    ['denied', { ...fresh, state: 'denied' as const }, 'Unknown, observed 1 minute ago, 2026-10-12 13:59:00 UTC, budget 5 minutes', 'unknown'],
    ['unavailable', { ...fresh, state: 'unavailable' as const }, 'Unknown, observed 1 minute ago, 2026-10-12 13:59:00 UTC, budget 5 minutes', 'unknown'],
  ])('%s is one element whose name carries the state and the absolute time', async (_name, props, label, state) => {
    await render(<FreshnessBadge {...props} />);
    expect(screen.getByLabelText(label)).toBeOnTheScreen();
    expect(screen.getByTestId(`freshness-${state}`)).toBeOnTheScreen();
  });

  test('without now the render time is used, and a product replaces the words', async () => {
    jest.useFakeTimers({ now: NOW });
    await render(<FreshnessBadge budgetMs={5 * MIN} observedAt={NOW - 10 * MIN} labels={{ stale: 'Perime' }} />);
    expect(screen.getByLabelText(/^Perime, observed 10 minutes ago/)).toBeOnTheScreen();
    jest.useRealTimers();
  });
});

describe('MetricTile', () => {
  const tile = (props: Partial<React.ComponentProps<typeof MetricTile>> = {}) => <MetricTile label="Runners online" value={7} denominator={10} freshness={fresh} {...props} />;

  test('a value with its denominator reads as one element', async () => {
    await render(tile());
    expect(screen.getByLabelText('Runners online, 7 of 10 (70%)')).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Fresh, observed 1 minute ago/)).toBeOnTheScreen();
  });

  test('an observed zero is shown as zero; unknown items are counted', async () => {
    await render(
      <>
        {tile({ value: 0, denominator: 40, label: 'Failed' })}
        {tile({ unknown: 2, label: 'Online' })}
      </>,
    );
    expect(screen.getByLabelText('Failed, 0 of 40 (0%)')).toBeOnTheScreen();
    expect(screen.getByLabelText('Online, 7 of 10 (70%), 2 unknown')).toBeOnTheScreen();
  });

  test.each([
    ['a missing value', { value: null }, 'Unknown'],
    ['an unavailable source', { value: 0, state: 'unavailable' as const }, 'Unavailable'],
    ['a denied source', { value: 5, state: 'denied' as const }, 'Not permitted'],
    ['a set with no items', { value: 0, denominator: 0 }, 'No items'],
    ['a count whose every item is unknown', { value: 0, denominator: 4, unknown: 4 }, 'Unknown'],
  ])('%s is a word and never 0', async (_n, props, word) => {
    await render(tile(props));
    expect(screen.getByLabelText(`Runners online, ${word}`)).toBeOnTheScreen();
  });

  test('without a denominator the value stands alone with its unit and unknown count', async () => {
    await render(tile({ denominator: undefined, value: 12, unit: ' jobs', unknown: 3, label: 'Queue' }));
    expect(screen.getByLabelText('Queue, 12 jobs, 3 unknown')).toBeOnTheScreen();
  });

  test('the freshness state follows the source state unless the tile sets its own', async () => {
    await render(tile({ state: 'partial' }));
    expect(screen.getByLabelText(/^Partial, observed/)).toBeOnTheScreen();
  });
});

describe('RatioBar', () => {
  test('the bar is one image named like the caption, with a known and a hatched unknown part', async () => {
    await render(<RatioBar label="Checks" ratio={{ numerator: 5, denominator: 10, unknown: 3 }} />);
    expect(screen.getByRole('image', { name: 'Checks: 5 of 10 (50%), 3 unknown' })).toBeOnTheScreen();
    expect(screen.getByTestId('ratio-known', hidden).props.width).toBe('50%');
    expect(screen.getByTestId('ratio-unknown', hidden).props.width).toBe('30%');
  });

  test.each([
    ['an observed zero', { numerator: 0, denominator: 10 }, 'Checks: 0 of 10 (0%)', false, false],
    ['an unavailable source', { numerator: 0, denominator: 10, state: 'unavailable' as const }, 'Checks: Unavailable', false, true],
    ['a denied source', { numerator: 3, denominator: 10, state: 'denied' as const }, 'Checks: Not permitted', false, true],
    ['no items', { numerator: 0, denominator: 0 }, 'Checks: No items', false, false],
    ['an invalid count', { numerator: 9, denominator: 4 }, 'Checks: Unknown', false, false],
  ])('%s draws the word and no fill', async (_n, ratio, name, known, unknown) => {
    await render(<RatioBar label="Checks" ratio={ratio} tone="danger" />);
    expect(screen.getByRole('image', { name })).toBeOnTheScreen();
    expect(screen.queryByTestId('ratio-known', hidden) !== null).toBe(known);
    expect(screen.queryByTestId('ratio-unknown', hidden) !== null).toBe(unknown);
  });
});

describe('StatusMatrix', () => {
  const items = [
    { id: 'forge', label: 'Forge approval', tone: 'success' as const, word: 'Approved' },
    { id: 'policy', label: 'Policy result', tone: 'danger' as const, word: 'Failed', detail: 'Rule signed-commits did not pass' },
    { id: 'coverage', label: 'Coverage', tone: 'partial' as const, word: 'Partial' },
  ];

  test('each status is its own element with its own tone and nothing is aggregated', async () => {
    await render(<StatusMatrix accessibilityLabel="Change status" items={items} />);
    expect(screen.getByRole('header', { name: 'Change status' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Forge approval, Approved')).toBeOnTheScreen();
    expect(screen.getByLabelText('Policy result, Failed, Rule signed-commits did not pass')).toBeOnTheScreen();
    expect(screen.getByLabelText('Coverage, Partial')).toBeOnTheScreen();
    // The badges are decorative here: the item already says the word, so they are not stops of their own.
    expect(screen.queryByTestId('badge-success')).toBeNull();
    expect(screen.getByTestId('badge-success', hidden)).toBeOnTheScreen();
    expect(screen.getByTestId('badge-danger', hidden)).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^badge-/, hidden)).toHaveLength(3);
  });

  test('an empty matrix retains its accessible collection heading', async () => {
    await render(<StatusMatrix accessibilityLabel="Nothing" items={[]} />);
    expect(screen.getByRole('header', { name: 'Nothing' })).toBeOnTheScreen();
  });
});

describe('Attribution', () => {
  test('the accountable owner and the executing delegate are two separate elements', async () => {
    await render(<Attribution owner={{ name: 'Mo', kind: 'human' }} delegate={{ name: 'build-agent-7', kind: 'agent' }} />);
    expect(screen.getByRole('text', { name: 'Accountable owner: Mo human' })).toBeOnTheScreen();
    expect(screen.getByRole('text', { name: 'Executed by: build-agent-7 agent' })).toBeOnTheScreen();
  });

  test('an unreported delegate is unknown; null means the owner acted directly; a missing owner is unknown', async () => {
    const { rerender } = await render(<Attribution owner={{ name: 'Mo' }} />);
    expect(screen.getByLabelText('Executed by: Not reported')).toBeOnTheScreen();
    await rerender(<Attribution owner={{ name: 'Mo' }} delegate={null} />);
    expect(screen.getByLabelText('Executed by: The owner acted directly')).toBeOnTheScreen();
    await rerender(<Attribution owner={null} delegate={{ name: 'agent' }} labels={{ owner: 'Responsable', notReported: 'Inconnu' }} />);
    expect(screen.getByLabelText('Responsable: Inconnu')).toBeOnTheScreen();
  });
});

describe('EvidencePanel', () => {
  const read = [
    { id: 'r1', label: 'Build log', revision: 'a1b2c3d' },
    { id: 'r2', label: 'Test report' },
  ];

  test('read and relied-upon evidence are two headed sections; unread reliance is flagged', async () => {
    await render(<EvidencePanel read={read} reliedOn={[read[1], { id: 'x', label: 'Signed attestation' }]} />);
    expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual(['Evidence read', 'Evidence relied on']);
    expect(screen.getByRole('text', { name: 'Build log, a1b2c3d' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Signed attestation, Relied on, not read')).toBeOnTheScreen();
    expect(screen.getAllByLabelText('Test report')).toHaveLength(2);
  });

  test('empty lists say so, in the product words', async () => {
    await render(<EvidencePanel read={[]} reliedOn={[]} labels={{ nothingRead: 'Rien lu' }} />);
    expect(screen.getByText('Rien lu')).toBeOnTheScreen();
    expect(screen.getByText('Nothing was relied on')).toBeOnTheScreen();
  });
});

describe('IntegrationTile', () => {
  const props = { product: 'Gateway', version: '1.4.2', scope: 'read: work, evidence', permissionEpoch: 12, pendingDeliveries: 3, freshness: fresh };

  test('the tile lists product, version, scope, epoch and pending in one element, and the observation in another', async () => {
    await render(<IntegrationTile {...props} />);
    expect(screen.getByRole('text', { name: 'Gateway, Version 1.4.2, Scope read: work, evidence, Permission epoch 12, Pending deliveries 3' })).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Fresh, observed 1 minute ago/)).toBeOnTheScreen();
  });

  test('zero pending is shown only for a reported zero; unreported fields are unknown', async () => {
    const { rerender } = await render(<IntegrationTile {...props} pendingDeliveries={0} />);
    expect(screen.getByLabelText(/Pending deliveries 0$/)).toBeOnTheScreen();
    await rerender(<IntegrationTile {...props} version={null} scope={null} permissionEpoch={null} pendingDeliveries={null} freshness={{ ...fresh, observedAt: null }} />);
    expect(screen.getByLabelText('Gateway, Version Not reported, Scope Not reported, Permission epoch Not reported, Pending deliveries Not reported')).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Unknown, never observed/)).toBeOnTheScreen();
  });

  test('a denied source makes the observation unknown and an own state wins', async () => {
    const { rerender } = await render(<IntegrationTile {...props} state="denied" labels={{ observed: 'Vu' }} />);
    expect(screen.getByLabelText(/^Unknown, observed 1 minute ago/)).toBeOnTheScreen();
    await rerender(<IntegrationTile {...props} state="denied" freshness={{ ...fresh, state: 'partial' }} />);
    expect(screen.getByLabelText(/^Partial, observed/)).toBeOnTheScreen();
  });
});
