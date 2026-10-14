import { act, render as baseRender, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';

import { Diff } from './Diff.tsx';
import { LogViewer } from './LogViewer.tsx';
import { Timeline } from './Timeline.tsx';

// FlashList shows its rows after its own load timer (it renders them hidden until then), so every render waits for it.
const settle = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 30)));
async function render(ui: Parameters<typeof baseRender>[0]) {
  const result = await baseRender(ui);
  await settle();
  return {
    ...result,
    rerender: async (next: Parameters<typeof baseRender>[0]) => {
      await result.rerender(next);
      await settle();
    },
  };
}

afterEach(() => jest.useRealTimers());

const E = '\u001b';
const PATCH = `--- a/src/a.ts
+++ b/src/a.ts
@@ -1,5 +1,6 @@
 one
-two
+TWO
+two and a half
 three
 four
 five
@@ -20,3 +20,3 @@
 twenty
-twenty one
+twenty-one
 twenty two
`;

describe('Diff', () => {
  test('each line is one element named by what happened to it, in the same words as the web', async () => {
    await render(<Diff label="Changes to a.ts" patch={PATCH} />);
    expect(screen.getByLabelText('Added line 2: TWO')).toBeOnTheScreen();
    expect(screen.getByLabelText('Removed line 2: two')).toBeOnTheScreen();
    expect(screen.getByLabelText('Unchanged line 1: one')).toBeOnTheScreen();
    expect(screen.getAllByText('3 added, 2 removed').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'File b/src/a.ts' })).toBeOnTheScreen();
    expect(screen.getByRole('heading', { name: /^Change 1 of 2: @@ -1,5 \+1,6 @@/ })).toBeOnTheScreen();
  });

  test('a read-only line is text rather than an inactive action', async () => {
    await render(<Diff label="Changes" patch={PATCH} />);
    expect(screen.getByRole('text', { name: 'Added line 2: TWO' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Added line 2: TWO' })).toBeNull();
  });

  test('pressing a line reports its anchor; the selected line is marked selected', async () => {
    const onAnchor = jest.fn();
    await render(<Diff label="Changes" patch={PATCH} onAnchor={onAnchor} anchor="diff-f0-R2" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Added line 3: two and a half' }));
    expect(onAnchor).toHaveBeenCalledWith('diff-f0-R3');
    expect(screen.getByLabelText('Added line 2: TWO').props.accessibilityState).toMatchObject({ selected: true });
  });

  test('the per hunk controls slot is rendered in each hunk header', async () => {
    const pressed: number[] = [];
    await render(
      <Diff
        label="Changes"
        patch={PATCH}
        renderHunkControls={({ hunk }) => <Text onPress={() => pressed.push(hunk.index)} accessibilityRole="button">{`Freeze ${hunk.index + 1}`}</Text>}
      />,
    );
    await fireEvent.press(screen.getByText('Freeze 1'));
    expect(pressed).toEqual([0]);
  });

  test('before and after text, an empty change and an invalid patch', async () => {
    await render(<Diff label="C" before={'a\nb\n'} after={'a\nB\n'} />);
    expect(screen.getByLabelText('Added line 2: B')).toBeOnTheScreen();
  });

  test('no changes and an invalid patch are said in words', async () => {
    const { unmount } = await render(<Diff label="C" before="same" after="same" />);
    expect(screen.getByText('No changes')).toBeOnTheScreen();
    await unmount();
    await render(<Diff label="C" patch="not a patch" />);
    expect(screen.getByText(/This change cannot be shown \(invalid-patch\)/)).toBeOnTheScreen();
  });

  test('hostile text is shown with visible markers and a giant line is cut with its count; rendering is bounded', async () => {
    const after = ['x'.repeat(2000), 'evil\u202egnp.exe', 'nul\u0000'].join('\n');
    await render(<Diff label="Hostile" before={'ok\n'} after={after} maxLineChars={100} />);
    expect(screen.getByLabelText('Added line 2: evil<U+202E>gnp.exe')).toBeOnTheScreen();
    expect(screen.getByLabelText('Added line 3: nul<U+0000>')).toBeOnTheScreen();
    expect(screen.queryByText(/<script>/)).toBeNull();
    expect(screen.getByLabelText(/^Added line 1: x+\. 1900 more characters not shown$/)).toBeOnTheScreen();
  });

  test('lines past maxLines wait behind Show more', async () => {
    const before = Array.from({ length: 40 }, (_, i) => `l${i}`).join('\n');
    const after = Array.from({ length: 40 }, (_, i) => `m${i}`).join('\n');
    await render(<Diff label="Big" before={before} after={after} maxLines={10} />);
    expect(screen.getByRole('button', { name: 'Show 72 more lines' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Show 72 more lines' }));
    expect(screen.getByRole('button', { name: 'Show 62 more lines' })).toBeOnTheScreen();
  });
});

describe('LogViewer', () => {
  const lines = ['start', `${E}[31mERROR${E}[0m disk full`, 'ok', 'error again'];

  test('lines are named by their number and plain text; sequences are not shown; the range is stated', async () => {
    await render(<LogViewer label="Build log" lines={lines} defaultFollow={false} />);
    expect(screen.getByLabelText('Line 2: ERROR disk full')).toBeOnTheScreen();
    expect(screen.queryByText(/\[31m/)).toBeNull();
    expect(screen.getByText(/^Lines 1 to \d+ of 4$/)).toBeOnTheScreen();
  });

  test('a read-only log does not expose line links without an anchor callback', async () => {
    await render(<LogViewer label="Build log" lines={lines} defaultFollow={false} />);
    expect(screen.getByRole('text', { name: 'Line 2: ERROR disk full' })).toBeOnTheScreen();
    expect(screen.getByRole('text', { name: 'Line 2: ERROR disk full' }).props.accessible).toBe(true);
    expect(screen.queryByRole('link', { name: 'Link to this line 2' })).toBeNull();
  });

  test('line context labels can be localized without changing escaped visible text', async () => {
    await render(<LogViewer label="Log" lines={['user\u202eexe.txt']} defaultFollow={false} labels={{ line: (number, text) => `Entry ${number}: ${text}` }} />);
    expect(screen.getByLabelText('Entry 1: user<U+202E>exe.txt')).toBeOnTheScreen();
    expect(screen.getByText('user<U+202E>exe.txt')).toBeOnTheScreen();
  });

  test('search counts and steps through matches', async () => {
    await render(<LogViewer label="Build log" lines={lines} defaultFollow={false} />);
    await fireEvent.changeText(screen.getByLabelText('Search the log'), 'error');
    expect(await screen.findByText('1 of 2')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Next match' }));
    expect(screen.getByText('2 of 2')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Search the log'), 'zzz');
    expect(await screen.findByText('No matches')).toBeOnTheScreen();
  });

  test('follow and pause are stated in words and toggled by the button', async () => {
    const onFollowChange = jest.fn();
    await render(<LogViewer label="Build log" lines={lines} onFollowChange={onFollowChange} />);
    expect(screen.getByText('Following the end of the log')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    expect(onFollowChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByText('Paused')).toBeOnTheScreen();
  });

  test('announcements are off until the switch is on, then one coalesced announcement per burst while following', async () => {
    jest.useFakeTimers();
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const { rerender } = await baseRender(<LogViewer label="Log" lines={['a']} />);
    await rerender(<LogViewer label="Log" lines={['a', 'b']} />);
    await jest.advanceTimersByTimeAsync(3000);
    expect(announce).not.toHaveBeenCalled();
    await fireEvent(screen.getByRole('switch', { name: 'Announce new lines' }), 'valueChange', true);
    await rerender(<LogViewer label="Log" lines={['a', 'b', 'c', 'd']} defaultAnnounce />);
    await jest.advanceTimersByTimeAsync(3000);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('2 new lines');
    announce.mockRestore();
    jest.useRealTimers();
  });

  test('line numbers report L<n> anchors and a range is marked', async () => {
    const onAnchor = jest.fn();
    await render(<LogViewer label="Log" lines={lines} defaultFollow={false} onAnchor={onAnchor} anchor="L2-L3" />);
    await fireEvent.press(screen.getAllByRole('link', { name: 'Link to this line 4' })[0] as never);
    expect(onAnchor).toHaveBeenCalledWith('L4');
    expect(screen.getByTestId('log-line-2').props.style.backgroundColor).toBeTruthy();
    expect(screen.getByTestId('log-line-1').props.style.backgroundColor).toBeFalsy();
  });

  test('hostile lines are text with visible markers; error lines are read with a prefix; an empty log says so', async () => {
    const { rerender } = await render(
      <LogViewer label="Log" lines={['user\u202eexe.txt', 'nul\u0000', `a${E}]0;pwned\u0007b`, 'boom']} defaultFollow={false} isError={(i) => i === 3} />,
    );
    expect(screen.getByLabelText('Line 1: user<U+202E>exe.txt')).toBeOnTheScreen();
    expect(screen.getByLabelText('Line 2: nul<U+0000>')).toBeOnTheScreen();
    expect(screen.getByLabelText('Line 3: ab')).toBeOnTheScreen();
    expect(screen.getByLabelText('Line 4: error: boom')).toBeOnTheScreen();
    await rerender(<LogViewer label="Log" lines={[]} />);
    expect(screen.getByText('No log lines yet')).toBeOnTheScreen();
  });
});

describe('Timeline', () => {
  const events = [
    { id: 'a', at: '2026-10-12T10:05:09Z', title: 'Claimed', actor: { name: 'agent-7', kind: 'agent' }, source: 'claims log', status: 'active', tone: 'info' as const },
    { id: 'b', at: '2026-10-13T08:00:00Z', title: 'Revision 4 saved', detail: 'Changed the acceptance list', links: [{ label: 'Open lineage', target: 'lineage:4' }] },
    { id: 'c', at: null, title: 'Imported without a time' },
  ];

  test('day headings in order, an event read as one sentence, an unrecorded time said in words', async () => {
    await render(<Timeline label="History" events={events} />);
    expect(screen.getAllByRole('heading').map((h) => h.props.children)).toEqual(['2026-10-13', '2026-10-12', 'Time not recorded']);
    expect(screen.getByLabelText('10:05:09, Claimed, by agent-7 (agent), from claims log, active')).toBeOnTheScreen();
    expect(screen.getByRole('text', { name: 'time not recorded, Imported without a time' })).toBeOnTheScreen();
  });

  test('a link reports itself and its event', async () => {
    const onOpen = jest.fn();
    await render(<Timeline label="History" events={events} onOpen={onOpen} />);
    await fireEvent.press(screen.getByRole('link', { name: 'Open lineage' }));
    expect(onOpen).toHaveBeenCalledWith({ label: 'Open lineage', target: 'lineage:4' }, expect.objectContaining({ id: 'b' }));
  });

  test('bounded with Show more, empty says so, hostile text has visible markers', async () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ id: `e${i}`, at: Date.UTC(2026, 9, 12, 0, 0, i), title: `event ${i}` }));
    const { rerender } = await render(<Timeline label="History" events={many} limit={10} />);
    expect(screen.getByRole('button', { name: 'Show 10 more' })).toBeOnTheScreen();
    await rerender(<Timeline label="History" events={[]} />);
    expect(screen.getByText('No events')).toBeOnTheScreen();
    await rerender(<Timeline label="History" events={[{ id: 'h', at: 1000, title: '<script>x</script>\u202etxt', actor: { name: 'a\u0000b' } }]} />);
    expect(screen.getByText('<script>x</script><U+202E>txt')).toBeOnTheScreen();
  });
});
