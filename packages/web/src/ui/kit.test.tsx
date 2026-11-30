import { TONES, toneGlyph } from '@moabualruz/rice-ui-tokens/tones';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { Icon, IconSprite } from './Icon';
import { IconButton } from './IconButton';
import { Badge, Button, Empty, Failed, Hints, Kbd, Legend, LegendItem, LegendTitle, Seg, Skeleton, Status, type Tone, ViewHead } from './kit';

test('the sprite carries every status and control symbol once and Icon draws the registry glyph inline', () => {
  const { container } = render(
    <>
      <IconSprite />
      <Icon name="i-check" />
    </>,
  );
  for (const id of ['s-success', 's-info', 's-warn', 's-danger', 's-neutral', 'i-chev', 'i-sun', 'i-moon', 'i-empty'])
    expect(container.querySelectorAll(`symbol#${id}`)).toHaveLength(1);
  const icon = container.querySelector('svg[data-icon="i-check"]');
  expect(icon).toHaveAttribute('viewBox', '0 0 16 16');
  expect(icon).toHaveAttribute('aria-hidden', 'true');
  expect(icon?.querySelector('path')).toHaveAttribute('stroke', 'currentColor');
});

test('a product adds its own symbols to the sprite and may override a built-in one', () => {
  const { container } = render(
    <IconSprite
      symbols={{
        'k-Thing': { viewBox: '0 0 16 16', body: <circle cx="8" cy="8" r="4" /> },
        'i-x': { viewBox: '0 0 8 8', body: <path d="M0 0h8" /> },
      }}
    />,
  );
  expect(container.querySelectorAll('symbol#k-Thing')).toHaveLength(1);
  expect(container.querySelector('symbol#i-x')).toHaveAttribute('viewBox', '0 0 8 8');
  expect(container.querySelectorAll('symbol#i-x')).toHaveLength(1);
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
  render(
    <Seg
      label="Filter by status"
      value="all"
      onChange={pick}
      options={[
        { value: 'all', label: 'All', count: 5 },
        { value: 'ready', label: 'Ready', count: 2 },
      ]}
    />,
  );
  const group = screen.getByRole('group', { name: 'Filter by status' });
  expect(group).toHaveTextContent('All 5Ready 2');
  expect(screen.getByRole('button', { name: 'All 5' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Ready 2' }));
  expect(pick).toHaveBeenCalledWith('ready');
});

test('Status is shape plus word, one distinct mark per tone', () => {
  const tones: Tone[] = ['success', 'info', 'warn', 'danger', 'neutral'];
  render(tones.map((tone) => <Status key={tone} tone={tone} word={`State ${tone}`} />));
  for (const tone of tones) {
    const st = screen.getByText(`State ${tone}`);
    expect(st).toHaveAttribute('data-tone', tone);
    expect(st.querySelector('svg')).toHaveAttribute('data-icon', `s-${tone}`);
  }
});

test('Badge draws its optional icon and Kbd outlines itself inside a button', () => {
  const { container } = render(
    <>
      <Badge icon="i-check">Verified</Badge>
      <Badge>Plain</Badge>
      <Button>
        Save <Kbd inButton>S</Kbd>
      </Button>
      <Kbd>K</Kbd>
    </>,
  );
  expect(screen.getByText('Verified').querySelector('svg')).toHaveAttribute('data-icon', 'i-check');
  expect(screen.getByText('Plain').querySelector('svg')).toBeNull();
  expect(container.querySelectorAll('kbd')).toHaveLength(2);
});

test('Status with a why shows the reason muted beside the mark, and both carry it as a tooltip', () => {
  render(<Status tone="danger" word="Offline" why="listener down" />);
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

test('Badge draws a non-color indicator for every tone, and each tone has its own', () => {
  const { container } = render(
    <>
      {TONES.map((tone) => (
        <Badge key={tone} tone={tone}>
          {`State ${tone}`}
        </Badge>
      ))}
      <Badge>No tone</Badge>
    </>,
  );
  const glyphs = TONES.map((tone) => {
    const badge = screen.getByText(`State ${tone}`);
    expect(badge).toHaveAttribute('data-tone', tone);
    const glyph = badge.querySelector('[data-glyph]');
    expect(glyph, tone).not.toBeNull();
    expect(glyph).toHaveAttribute('aria-hidden', 'true');
    expect(glyph?.textContent).toBe(toneGlyph[tone].glyph);
    expect(glyph).toHaveAttribute('data-glyph', toneGlyph[tone].shape);
    return glyph?.textContent;
  });
  expect(new Set(glyphs).size).toBe(TONES.length);
  expect(screen.getByText('No tone').querySelector('[data-glyph]')).toBeNull();
  expect(container.querySelectorAll('[data-glyph]')).toHaveLength(TONES.length);
});

test('user-visible words come from props: Failed and Hints take labels with English defaults', () => {
  render(
    <>
      <Failed what="die Liste" error="Error: 503" retry={() => undefined} labels={{ title: (what) => `${what} konnte nicht geladen werden`, retry: 'Noch einmal' }} />
      <Hints items={[[['G'], 'weiter']]} label="Tastenkürzel" />
    </>,
  );
  expect(screen.getByRole('alert')).toHaveTextContent('die Liste konnte nicht geladen werden');
  expect(screen.getByRole('button', { name: 'Noch einmal' })).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'Tastenkürzel' })).toBeInTheDocument();
  expect(screen.queryByText('Try again')).toBeNull();
});

// The compile-time half of the accessible-name convention runs in `tsc --noEmit` (npm run typecheck): an
// icon-only control must be given its name, so these @ts-expect-error lines fail the build if they compile.
function iconOnlyControlsNeedAName() {
  // @ts-expect-error IconButton has no visible text, so label is required
  <IconButton icon="i-x" />;
  // @ts-expect-error label must be a string
  <IconButton icon="i-x" label={undefined} />;
  <IconButton icon="i-x" label="Close" />;
}
void iconOnlyControlsNeedAName;
