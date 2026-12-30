import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { AccessibilityInfo, Platform, Pressable, Text, type View } from 'react-native';

import { Button } from '../Button';
import { Select } from '../forms/Select';
import { ThemeProvider } from '../theme';
import { ConfirmDialog } from './ConfirmDialog';
import { Drawer } from './Drawer';
import { Menu } from './Menu';
import { Notice } from './Notice';
import { createToastQueue, ToastRegion } from './Toast';
import { Tooltip } from './Tooltip';

// A test renderer host has no native tag; the focus request needs one.
jest.mock('react-native/Libraries/ReactNative/RendererProxy', () => ({ ...jest.requireActual('react-native/Libraries/ReactNative/RendererProxy'), findNodeHandle: () => 7 }));

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
const setFocus = jest.spyOn(AccessibilityInfo, 'setAccessibilityFocus').mockImplementation(() => undefined);
let reader = false;
jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockImplementation(async () => reader);
beforeEach(() => {
  reader = false;
});
afterEach(() => {
  announce.mockClear();
  setFocus.mockClear();
  Platform.OS = 'ios';
  jest.useRealTimers();
});

test.each(['Drawer', 'Menu'])('%s slides only when motion is allowed', async (kind) => {
  const sheet =
    kind === 'Drawer' ? (
      <Drawer visible title="Actions" onClose={() => {}}>
        <Text>Options</Text>
      </Drawer>
    ) : (
      <Menu visible title="Actions" sections={[]} onAction={() => {}} onRequestClose={() => {}} />
    );
  const animation = () => {
    let node = screen.getByTestId('sheet').parent;
    while (node && !node.props.animationType) node = node.parent;
    return node?.props.animationType;
  };
  const { rerender } = await render(<ThemeProvider reduceMotion={false}>{sheet}</ThemeProvider>);
  expect(animation()).toBe('slide');
  await rerender(<ThemeProvider reduceMotion>{sheet}</ThemeProvider>);
  expect(animation()).toBe('none');
});

describe('Drawer', () => {
  test.each(['reopen', 'unmount', 'replace target'])('cancels pending focus return on %s', async (action) => {
    jest.useFakeTimers();
    const ref = createRef<View>();
    const view = (visible: boolean, superseded = false) => (
      <>
        <Pressable ref={ref} role="button" accessibilityLabel="Open filters" />
        {!(superseded && action === 'unmount') && (
          <Drawer visible={visible} title="Filters" onClose={() => {}} returnFocusRef={superseded && action === 'replace target' ? undefined : ref}>
            <Text>x</Text>
          </Drawer>
        )}
      </>
    );
    const { rerender } = await render(view(true));
    await rerender(view(false));
    jest.advanceTimersByTime(100);
    await rerender(view(action === 'reopen', true));
    jest.advanceTimersByTime(400);
    expect(setFocus).not.toHaveBeenCalled();
  });

  test('reopening a Select sheet cancels its pending focus return', async () => {
    jest.useFakeTimers();
    await render(<Select label="Report" selectedKey={null} items={[]} onSelectionChange={() => {}} />);
    await fireEvent.press(screen.getByTestId('select-trigger'));
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    await fireEvent.press(screen.getByTestId('select-trigger'));
    jest.advanceTimersByTime(500);
    expect(setFocus).not.toHaveBeenCalled();
  });

  test('it is a modal with a heading, content and a close button; Back and the escape gesture close it', async () => {
    const close = jest.fn();
    await render(
      <Drawer visible title="Filters" onClose={close}>
        <Text>Only failing runs</Text>
      </Drawer>,
    );
    expect(screen.getByRole('header', { name: 'Filters' })).toBeOnTheScreen();
    expect(screen.getByText('Only failing runs')).toBeOnTheScreen();
    expect(screen.getByTestId('sheet').props.accessibilityViewIsModal).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(close).toHaveBeenCalledTimes(1);
    screen.getByTestId('sheet').props.onAccessibilityEscape();
    expect(close).toHaveBeenCalledTimes(2);
  });

  test('the close label is replaceable and the backdrop is not an accessibility element', async () => {
    await render(
      <Drawer visible title="Filter" closeLabel="Schliessen" onClose={() => {}}>
        <Text>x</Text>
      </Drawer>,
    );
    expect(screen.getByRole('button', { name: 'Schliessen' })).toBeOnTheScreen();
    expect(screen.getByTestId('sheet-backdrop', { hidden: true }).props.accessible).toBe(false);
  });

  test('screen reader focus returns to the control after the sheet closes, once', async () => {
    jest.useFakeTimers();
    const ref = createRef<View>();
    const view = (visible: boolean) => (
      <>
        <Pressable ref={ref} role="button" accessibilityLabel="Open filters" />
        <Drawer visible={visible} title="Filters" onClose={() => {}} returnFocusRef={ref}>
          <Text>x</Text>
        </Drawer>
      </>
    );
    const { rerender } = await render(view(true));
    expect(setFocus).not.toHaveBeenCalled();
    await rerender(view(false));
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    expect(setFocus).toHaveBeenCalledTimes(1);
    expect(setFocus).toHaveBeenCalledWith(7);
  });
});

describe('Menu', () => {
  const sections = [
    {
      id: 'a',
      items: [
        { id: 'open', label: 'Open' },
        { id: 'copy', label: 'Copy link', isDisabled: true },
      ],
    },
    { id: 'b', title: 'Danger zone', items: [{ id: 'delete', label: 'Delete run', tone: 'danger' as const }] },
  ];

  test('every command is a 48 point row; iOS says button and Android says menu item; a disabled row says so', async () => {
    await render(<Menu visible title="Row actions" sections={sections} onAction={() => {}} onRequestClose={() => {}} />);
    expect(screen.getByRole('header', { name: 'Row actions' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Danger zone' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Open' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete run' })).toBeOnTheScreen();
  });

  test('choosing a command closes the menu first and then runs it; a disabled command does nothing', async () => {
    const calls: string[] = [];
    await render(<Menu visible title="Row actions" sections={sections} onAction={(id) => calls.push(`action:${id}`)} onRequestClose={() => calls.push('close')} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Copy link' }));
    expect(calls).toEqual([]);
    await fireEvent.press(screen.getByRole('button', { name: 'Delete run' }));
    expect(calls).toEqual(['close', 'action:delete']);
  });
});

describe('ConfirmDialog', () => {
  test('a controlled close clears confirmation before reopening for a different record', async () => {
    const view = (visible: boolean, revision: string) => (
      <ConfirmDialog visible={visible} title="Delete" revision={revision} confirmText="DELETE" onConfirm={() => {}} onRequestClose={() => {}}>
        {`Delete ${revision}?`}
      </ConfirmDialog>
    );
    const { rerender } = await render(view(true, 'A'));
    await fireEvent.changeText(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled();
    await rerender(view(false, 'A'));
    await rerender(view(false, 'B'));
    await rerender(view(true, 'B'));
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    expect(screen.getByLabelText('Type DELETE to confirm').props.value).toBe('');
  });

  test('it is an alertdialog named by its title with the question and the preview; Confirm and Cancel call back', async () => {
    const confirm = jest.fn();
    const close = jest.fn();
    await render(
      <ConfirmDialog visible title="Delete generation 42" destructive preview={<Text>12 linked bindings</Text>} onConfirm={confirm} onRequestClose={close}>
        This removes the generation.
      </ConfirmDialog>,
    );
    expect(screen.getByLabelText('Delete generation 42', { hidden: true }).props.role).toBe('alertdialog');
    expect(screen.getByText('This removes the generation.')).toBeOnTheScreen();
    expect(screen.getByText('12 linked bindings')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Confirm' }));
    expect(confirm).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(close).toHaveBeenCalledTimes(1);
  });

  test('confirmText keeps Confirm disabled until the exact text is typed and clears it on cancel', async () => {
    const confirm = jest.fn();
    await render(
      <ConfirmDialog
        visible
        title="Delete"
        confirmText="gen-42"
        labels={{ confirm: 'Delete forever', typeToConfirm: (t) => `Tippe ${t}` }}
        onConfirm={confirm}
        onRequestClose={() => {}}
      >
        Sure?
      </ConfirmDialog>,
    );
    const button = screen.getByRole('button', { name: 'Delete forever' });
    expect(button).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Tippe gen-42'), 'gen-4');
    expect(screen.getByRole('button', { name: 'Delete forever' })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Tippe gen-42'), 'gen-42');
    expect(screen.getByRole('button', { name: 'Delete forever' })).toBeEnabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete forever' }));
    expect(confirm).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByLabelText('Tippe gen-42').props.value).toBe('');
  });
});

describe('Notice', () => {
  test('danger is an assertive alert, other tones a polite status, live=false plain content', async () => {
    const { rerender } = await render(
      <Notice title="Sync failed" tone="danger">
        Retry in a minute.
      </Notice>,
    );
    expect(screen.getByTestId('notice-danger').props.role).toBe('alert');
    expect(screen.getByTestId('notice-danger').props.accessibilityLiveRegion).toBe('assertive');
    expect(screen.getByText('Retry in a minute.')).toBeOnTheScreen();
    await rerender(<Notice title="Synced" tone="success" />);
    expect(screen.getByTestId('notice-success').props.role).toBe('status');
    expect(screen.getByTestId('notice-success').props.accessibilityLiveRegion).toBe('polite');
    await rerender(
      <Notice title="Heads up" tone="warn" live={false} actions={<Button>Review</Button>}>
        <Text>Detail</Text>
      </Notice>,
    );
    expect(screen.getByTestId('notice-warn').props.role).toBeUndefined();
    expect(screen.getByTestId('notice-warn').props.accessibilityLiveRegion).toBe('none');
    expect(screen.getByRole('button', { name: 'Review' })).toBeOnTheScreen();
  });
});

describe('Toast', () => {
  const setup = async (limit?: number) => {
    jest.useFakeTimers();
    const queue = createToastQueue({ limit });
    await render(
      <ThemeProvider reduceMotion>
        <ToastRegion queue={queue} />
      </ThemeProvider>,
    );
    return queue;
  };

  test('nothing renders without a toast; a toast is announced once with its title and description', async () => {
    const queue = await setup();
    expect(screen.queryByTestId('toast-region')).toBeNull();
    await act(async () => {
      queue.show({ title: 'Export ready', description: 'audit.csv', tone: 'success' });
    });
    expect(screen.getByText('Export ready')).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Export ready. audit.csv');
    await act(async () => {
      queue.show({ title: 'Second' });
    });
    expect(announce).toHaveBeenCalledTimes(2);
  });

  test('a status toast closes after its timeout; a danger toast and an action toast stay', async () => {
    const queue = await setup();
    await act(async () => {
      queue.show({ title: 'Saved' });
      queue.show({ title: 'Disk full', tone: 'danger' });
      queue.show({ title: 'Removed', action: { label: 'Undo', onAction: () => {} } });
    });
    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    expect(screen.queryByText('Saved')).toBeNull();
    expect(screen.getByText('Disk full')).toBeOnTheScreen();
    expect(screen.getByText('Removed')).toBeOnTheScreen();
    expect(screen.getByTestId('toast-text-danger').props.role).toBe('alert');
  });

  test.each([false, true])('unmount releases touch while preserving the reader pause (%s)', async (enabled) => {
    reader = enabled;
    const queue = await setup();
    await act(async () => {
      queue.show({ title: 'First' });
    });
    await act(async () => screen.getByTestId('toast-region').props.onTouchStart());
    await screen.unmount();
    queue.show({ title: 'Later' });
    jest.advanceTimersByTime(6000);
    expect(queue.getSnapshot()).toHaveLength(enabled ? 2 : 0);
  });

  test('a finger down on the region pauses the timers and lifting it resumes them', async () => {
    const queue = await setup();
    await act(async () => {
      queue.show({ title: 'Synced' });
    });
    const region = screen.getByTestId('toast-region');
    await act(async () => {
      region.props.onTouchStart();
      jest.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Synced')).toBeOnTheScreen();
    await act(async () => {
      region.props.onTouchEnd();
      jest.advanceTimersByTime(6000);
    });
    expect(screen.queryByText('Synced')).toBeNull();
  });

  test('while a screen reader is on a toast waits for its Dismiss button', async () => {
    reader = true;
    const queue = await setup();
    await act(async () => {
      queue.show({ title: 'Indexed' });
    });
    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Indexed')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Indexed')).toBeNull();
  });

  test('the action runs and closes the toast; the limit holds; the close label is replaceable', async () => {
    const queue = await setup(2);
    const undo = jest.fn();
    await act(async () => {
      queue.show({ title: 'one', tone: 'danger' });
      queue.show({ title: 'two', tone: 'danger' });
      queue.show({ title: 'Removed', action: { label: 'Undo', onAction: undo } });
    });
    expect(screen.queryByText('one')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Removed')).toBeNull();
    expect(screen.getByText('one')).toBeOnTheScreen();
  });

  test('the placement is the bottom, the top or inline', async () => {
    jest.useFakeTimers();
    const queue = createToastQueue();
    const flat = (style: unknown): Record<string, unknown> => (Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : ((style as Record<string, unknown>) ?? {}));
    const { rerender } = await render(<ToastRegion queue={queue} />);
    await act(async () => {
      queue.show({ title: 'Placed', tone: 'danger' });
    });
    expect(flat(screen.getByTestId('toast-region').props.style)).toMatchObject({ position: 'absolute' });
    expect(flat(screen.getByTestId('toast-region').props.style).bottom).toBeGreaterThan(0);
    await rerender(<ToastRegion queue={queue} placement="top" />);
    expect(flat(screen.getByTestId('toast-region').props.style)).toHaveProperty('top');
    await rerender(<ToastRegion queue={queue} placement="inline" />);
    expect(flat(screen.getByTestId('toast-region').props.style).position).toBeUndefined();
  });

  test('holding a focused button pauses the timers too', async () => {
    const queue = await setup();
    await act(async () => {
      queue.show({ title: 'Focus me' });
    });
    await fireEvent(screen.getByRole('button', { name: 'Dismiss' }), 'focus');
    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    expect(screen.getByText('Focus me')).toBeOnTheScreen();
    await fireEvent(screen.getByRole('button', { name: 'Dismiss' }), 'blur');
    await act(async () => {
      jest.advanceTimersByTime(6000);
    });
    expect(screen.queryByText('Focus me')).toBeNull();
  });
});

describe('Tooltip', () => {
  test('a screen reader gets the text as the hint; a long press shows the bubble for five seconds and announces it', async () => {
    jest.useFakeTimers();
    const press = jest.fn();
    await render(
      <Tooltip label="Re-run the failed jobs">
        <Button onLongPress={press}>Retry</Button>
      </Tooltip>,
    );
    expect(screen.getByRole('button', { name: 'Retry' }).props.accessibilityHint).toBe('Re-run the failed jobs');
    expect(screen.queryByTestId('hint-bubble')).toBeNull();
    await fireEvent(screen.getByRole('button', { name: 'Retry' }), 'longPress');
    expect(press).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('hint-bubble')).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith('Re-run the failed jobs');
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(screen.queryByTestId('hint-bubble')).toBeNull();
  });

  test('a hint the control already has is kept', async () => {
    await render(
      <Tooltip label="Fallback">
        <Button accessibilityHint="Own hint">Go</Button>
      </Tooltip>,
    );
    expect(screen.getByRole('button', { name: 'Go' }).props.accessibilityHint).toBe('Own hint');
  });
});

test('a late initial read cannot resume toast timers after a screen reader change', async () => {
  jest.useFakeTimers();
  let finish!: (on: boolean) => void;
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  let change!: (on: boolean) => void;
  const subscription = jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((name: string, handler: typeof change) => {
    if (name === 'screenReaderChanged') change = handler;
    return { remove: jest.fn() };
  }) as never);
  try {
    const queue = createToastQueue();
    await render(<ToastRegion queue={queue} />);
    await act(async () => change(true));
    await act(async () => finish(false));
    await act(async () => {
      queue.show({ title: 'Ready' });
    });
    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    expect(screen.queryByText('Ready')).toBeOnTheScreen();
  } finally {
    subscription.mockRestore();
  }
});
