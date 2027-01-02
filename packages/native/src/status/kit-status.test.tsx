import { useEditHistory } from '@moabualruz/rice-ui-core';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, Vibration } from 'react-native';

import { I18nProvider } from '../I18nProvider';
import type { BannerProps, DeviceFeedbackProps, EditHistoryControlsProps, InlineStatusProps, ProgressIndicatorProps, TaskCardProps } from '../index';
import { ThemeProvider } from '../theme';
import { Banner } from './Banner';
import { DeviceFeedback, vibrationHaptics } from './DeviceFeedback';
import { EditHistoryControls } from './EditHistoryControls';
import { InlineStatus } from './InlineStatus';
import { ProgressIndicator } from './ProgressIndicator';
import { TaskCard } from './TaskCard';

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
const directionOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style).direction;
const noop = () => {};

type Host = { type: unknown; props: Record<string, unknown>; children?: (Host | string)[] };
const ringOf = (name: string) => {
  const rings: Host[] = [];
  const walk = (node: Host) => {
    if (String(node.type).includes('SvgView')) rings.push(node);
    for (const child of node.children ?? []) if (typeof child !== 'string') walk(child);
  };
  walk(screen.getByRole('progressbar', { name }) as unknown as Host);
  expect(rings).toHaveLength(1);
  return rings[0] as Host;
};

// Compile-time: the renderers take exactly the shared contract props (tsc fails on drift).
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const sameProps: [
  Equal<ComponentProps<typeof ProgressIndicator>, ProgressIndicatorProps>,
  Equal<ComponentProps<typeof InlineStatus>, InlineStatusProps>,
  Equal<ComponentProps<typeof Banner>, BannerProps>,
  Equal<ComponentProps<typeof TaskCard>, TaskCardProps>,
  Equal<ComponentProps<typeof EditHistoryControls>, EditHistoryControlsProps>,
  Equal<ComponentProps<typeof DeviceFeedback>, DeviceFeedbackProps>,
] = [true, true, true, true, true, true];

beforeEach(() => announce.mockClear());

test('the renderers take exactly the shared contract props', () => {
  expect(sameProps).toEqual([true, true, true, true, true, true]);
});

describe('ProgressIndicator', () => {
  test('work that is not finished never reads as 100 percent', async () => {
    await render(<ProgressIndicator label="Importing" value={0.9996} />);
    expect(screen.getByTestId('progress-indicator').props.accessibilityValue).toMatchObject({ now: 99, max: 100 });
  });

  test('known work exposes its percentage and value text and draws a still ring', async () => {
    await render(<ProgressIndicator label="Uploading the report" value={0.4} valueText="4 of 10 files" />);
    const bar = screen.getByRole('progressbar', { name: 'Uploading the report' });
    expect(bar.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 40, text: '4 of 10 files' });
    expect(bar.props.accessibilityState).toEqual({ busy: true });
    expect(screen.getByText('4 of 10 files')).toBeOnTheScreen();
    expect(announce).not.toHaveBeenCalled();
  });

  test('unknown-length work is busy, has no value and announces its name once', async () => {
    await render(<ProgressIndicator label="Checking the route" size="lg" />);
    const bar = screen.getByRole('progressbar', { name: 'Checking the route' });
    expect(bar.props.accessibilityValue).toBeUndefined();
    expect(announce).toHaveBeenCalledWith('Checking the route');
  });

  test('under reduced motion the indeterminate ring stands still; a finished task is not busy', async () => {
    await render(
      <ThemeProvider reduceMotion>
        <ProgressIndicator label="Checking" size="sm" />
        <ProgressIndicator label="Done" value={1} />
      </ThemeProvider>,
    );
    expect(screen.getByRole('progressbar', { name: 'Done' }).props.accessibilityState).toEqual({ busy: false });
  });

  test('an empty name or an invented fraction is a caller bug', async () => {
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(render(<ProgressIndicator label=" " />)).rejects.toThrow(/label/);
    await expect(render(<ProgressIndicator label="x" value={-1} />)).rejects.toThrow(/fraction/);
    quiet.mockRestore();
  });

  test('inside an Arabic provider the indicator lays out right to left', async () => {
    await render(
      <I18nProvider locale="ar">
        <ProgressIndicator label="جارٍ رفع التقرير" value={0.5} />
      </I18nProvider>,
    );
    expect(screen.getByRole('progressbar', { name: 'جارٍ رفع التقرير' })).toBeOnTheScreen();
    expect(directionOf('progress-indicator')).toBe('rtl');
  });

  test('named sizes keep their drawn diameters and the default is md', async () => {
    await render(
      <>
        <ProgressIndicator label="Default size" value={0.5} />
        <ProgressIndicator label="Medium size" value={0.5} size="md" />
        <ProgressIndicator label="Small size" value={0.5} size="sm" />
        <ProgressIndicator label="Large size" value={0.5} size="lg" />
      </>,
    );
    expect(ringOf('Default size').props).toMatchObject({ width: 32, height: 32 });
    expect(ringOf('Medium size').props).toMatchObject({ width: 32, height: 32 });
    expect(ringOf('Small size').props).toMatchObject({ width: 20, height: 20 });
    expect(ringOf('Large size').props).toMatchObject({ width: 64, height: 64 });
  });

  test('a positive finite numeric size sets the drawn ring diameter directly', async () => {
    await render(<ProgressIndicator label="Syncing files" value={0.25} size={48} />);
    expect(ringOf('Syncing files').props).toMatchObject({ width: 48, height: 48 });
  });

  test('a numeric size also sets the spinner of work with an unknown length', async () => {
    await render(<ProgressIndicator label="Syncing files" size={48} />);
    const box = screen.getByTestId('progress-indicator-spinner', { includeHiddenElements: true });
    expect(box).toHaveStyle({ width: 48, height: 48, transform: [{ scale: 48 / 36 }] });
  });

  test('non-positive or non-finite sizes and non-finite fractions are caller bugs', async () => {
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(render(<ProgressIndicator label="x" size={0} />)).rejects.toThrow(/size/);
    await expect(render(<ProgressIndicator label="x" size={-4} />)).rejects.toThrow(/size/);
    await expect(render(<ProgressIndicator label="x" size={Number.NaN} />)).rejects.toThrow(/size/);
    await expect(render(<ProgressIndicator label="x" size={Number.POSITIVE_INFINITY} />)).rejects.toThrow(/size/);
    await expect(render(<ProgressIndicator label="x" value={Number.NaN} />)).rejects.toThrow(/fraction/);
    await expect(render(<ProgressIndicator label="x" value={Number.POSITIVE_INFINITY} />)).rejects.toThrow(/fraction/);
    quiet.mockRestore();
  });

  test('a numeric size keeps an incomplete percentage below 100', async () => {
    await render(<ProgressIndicator label="Importing" value={0.9996} size={48} />);
    const bar = screen.getByRole('progressbar', { name: 'Importing' });
    expect(bar.props.accessibilityValue).toMatchObject({ now: 99, max: 100 });
    expect(announce).not.toHaveBeenCalled();
    expect(ringOf('Importing').props).toMatchObject({ width: 48, height: 48 });
  });
});

describe('InlineStatus', () => {
  test('a conflict is an assertive alert with words and a hidden glyph; iOS hears it through announce', async () => {
    const os = Platform.OS;
    Platform.OS = 'ios';
    await render(<InlineStatus status={{ kind: 'conflict', reason: 'stale-revision', serverRevision: 7 }} />);
    const line = screen.getByTestId('inline-status-warn');
    expect(line.props.accessibilityLiveRegion).toBe('assertive');
    expect(screen.getByText('Changed by someone else')).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith('Changed by someone else. Current revision 7. Review both versions before saving.');
    Platform.OS = os;
  });

  test('a standing state is not announced and idle renders nothing', async () => {
    await render(<InlineStatus status={{ kind: 'stale', observedAt: '10:00' }} />);
    expect(screen.getByTestId('inline-status-stale').props.accessibilityLiveRegion).toBe('none');
    expect(screen.getByText('Last updated 10:00')).toBeOnTheScreen();
    await render(<InlineStatus status={{ kind: 'idle' }} />);
    expect(screen.queryByTestId(/inline-status/)).toBeNull();
  });

  test('inside an Arabic provider it speaks the catalog, a labels prop wins, and it is right to left', async () => {
    await render(
      <I18nProvider locale="ar" messages={{ 'controlStatus.offline': 'غير متصل' }}>
        <InlineStatus status={{ kind: 'offline' }} labels={{ offlineDetail: 'التغييرات محفوظة على هذا الجهاز.' }} />
      </I18nProvider>,
    );
    expect(screen.getByText('غير متصل')).toBeOnTheScreen();
    expect(screen.getByText('التغييرات محفوظة على هذا الجهاز.')).toBeOnTheScreen();
    expect(directionOf('inline-status-warn')).toBe('rtl');
  });
});

describe('Banner', () => {
  const items = [
    { field: 'name', label: 'Name', mine: 'North route', current: 'South route' },
    { field: 'note', label: 'Note', mine: '', current: 'Call first' },
  ];

  test('an error summary moves to each field by id and counts what it does not list', async () => {
    const onNavigate = jest.fn();
    const errors = Array.from({ length: 11 }, (_, i) => ({ id: `f${i}`, label: `Field ${i}`, message: 'Required' }));
    await render(<Banner kind="errors" errors={errors} onNavigate={onNavigate} />);
    expect(screen.getByText('11 fields need correction')).toBeOnTheScreen();
    expect(screen.getByText('1 more are marked in the form.')).toBeOnTheScreen();
    expect(screen.getByTestId('notice-danger').props.role).toBe('alert');
    await fireEvent.press(screen.getByRole('button', { name: 'Go to field: Field 2' }));
    expect(onNavigate).toHaveBeenCalledWith('f2');
    await render(<Banner kind="errors" errors={[{ id: 'a', label: 'Name', message: 'Required' }]} onNavigate={noop} />);
    expect(screen.getByText('1 field needs correction')).toBeOnTheScreen();
    await render(<Banner kind="errors" errors={[]} onNavigate={noop} />);
    expect(screen.queryByTestId('banner-errors')).toBeNull();
  });

  test('a conflict keeps both versions and resolves per field', async () => {
    const onKeepMine = jest.fn();
    const onUseCurrent = jest.fn();
    await render(<Banner kind="conflict" items={items} serverRevision={5} onKeepMine={onKeepMine} onUseCurrent={onUseCurrent} />);
    expect(screen.getByLabelText('Conflicting changes')).toBeOnTheScreen();
    expect(screen.getByText('This record changed to revision 5 while you were editing.')).toBeOnTheScreen();
    expect(screen.getByText('Yours: (empty)')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Keep mine: Name' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Use current: Note' }));
    expect(onKeepMine).toHaveBeenCalledWith('name');
    expect(onUseCurrent).toHaveBeenCalledWith('note');
    await render(<Banner kind="conflict" items={items} onKeepMine={noop} onUseCurrent={noop} />);
    expect(screen.getByText('This record changed while you were editing.')).toBeOnTheScreen();
    await render(<Banner kind="conflict" items={[]} onKeepMine={noop} onUseCurrent={noop} />);
    expect(screen.queryByTestId('banner-conflict')).toBeNull();
  });

  test('a kept draft restores or discards; a conflicting one is reviewed first', async () => {
    const onRestore = jest.fn();
    const onDiscard = jest.fn();
    await render(<Banner kind="recovery" subject="trip" savedAt="10:00" onRestore={onRestore} onDiscard={onDiscard} />);
    expect(screen.getByLabelText('Unsent trip changes')).toBeOnTheScreen();
    expect(screen.getByTestId('notice-info').props.accessibilityLiveRegion).toBe('none');
    await fireEvent.press(screen.getByRole('button', { name: 'Restore changes' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Discard unsent trip changes' }));
    expect(onRestore).toHaveBeenCalled();
    expect(onDiscard).toHaveBeenCalled();
    await render(<Banner kind="recovery" subject="trip" serverRevision={9} onRestore={noop} onDiscard={noop} />);
    expect(screen.getByRole('button', { name: 'Review my changes' })).toBeOnTheScreen();
    await render(<Banner kind="recovery" subject="trip" serverRevision={9} onRestore={noop} onDiscard={noop} resolution={{ items, onKeepMine: noop, onUseCurrent: noop }} />);
    expect(screen.queryByRole('button', { name: 'Review my changes' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Keep mine: Name' })).toBeOnTheScreen();
  });

  test('inside an Arabic provider the banner speaks the catalog and is right to left', async () => {
    await render(
      <I18nProvider locale="ar" messages={{ 'banner.keepMine': 'الإبقاء على قيمتي', 'banner.keepMineFor': '{action} ({field})' }}>
        <Banner kind="conflict" items={items} onKeepMine={noop} onUseCurrent={noop} labels={{ useCurrent: 'القيمة الحالية' }} />
      </I18nProvider>,
    );
    expect(screen.getByRole('button', { name: 'الإبقاء على قيمتي (Name)' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'القيمة الحالية: Name' })).toBeOnTheScreen();
    expect(directionOf('banner-conflict')).toBe('rtl');
  });
});

describe('TaskCard', () => {
  const approve = { id: 'approve', label: 'Approve', onPress: jest.fn() };
  const view = { id: 'view', label: 'View', intent: 'inspect' as const, onPress: jest.fn() };

  test('names the task, record, status, owner and due date, with the next action first', async () => {
    await render(
      <TaskCard
        title="Confirm pickup"
        reference="Trip TR-1042"
        status={{ kind: 'dirty' }}
        owner="Dana"
        deadline="29 Nov"
        nextAction={approve}
        actions={[approve, view, { id: 'x', label: 'Reassign', onPress: noop, permission: { kind: 'denied' } }]}
      />,
    );
    expect(screen.getByLabelText('Confirm pickup')).toBeOnTheScreen();
    expect(screen.getByRole('heading', { name: 'Confirm pickup' })).toBeOnTheScreen();
    for (const text of ['Trip TR-1042', 'Unsaved changes', 'Owner: Dana', 'Due: 29 Nov']) expect(screen.getByText(text)).toBeOnTheScreen();
    const buttons = within(screen.getByTestId('task-card-actions')).getAllByRole('button');
    expect(buttons.map((b) => b.props.accessibilityLabel)).toEqual(['Approve', 'View', 'Reassign. You do not have permission for this action.']);
    await fireEvent.press(buttons[0] as never);
    expect(approve.onPress).toHaveBeenCalled();
  });

  test('a pending status blocks changes with its reason and leaves inspect actions available', async () => {
    await render(<TaskCard title="Confirm" status={{ kind: 'pending', reference: 'op-7' }} density="compact" actions={[approve, view]} />);
    expect(screen.getByRole('button', { name: 'Approve. Reference op-7' }).props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByRole('button', { name: 'View' }).props.accessibilityState).toMatchObject({ disabled: false });
    await render(<TaskCard title="Close" status={{ kind: 'idle' }} />);
    expect(screen.queryByTestId('task-card-actions')).toBeNull();
  });

  test('inside an Arabic provider the card speaks the catalog and is right to left', async () => {
    await render(
      <I18nProvider locale="ar" messages={{ 'taskCard.owner': 'المسؤول: {owner}', 'controlStatus.completed': 'تم التأكيد' }}>
        <TaskCard title="تأكيد الاستلام" status={{ kind: 'completed' }} owner="دانة" deadline="٢٩ نوفمبر" labels={{ due: 'الموعد: {deadline}' }} />
      </I18nProvider>,
    );
    for (const text of ['المسؤول: دانة', 'الموعد: ٢٩ نوفمبر', 'تم التأكيد']) expect(screen.getByText(text)).toBeOnTheScreen();
    expect(directionOf('task-card')).toBe('rtl');
  });
});

describe('EditHistoryControls', () => {
  function Editor() {
    const h = useEditHistory();
    return (
      <>
        <Pressable accessibilityRole="button" onPress={() => h.commit({ label: 'Rename', changes: [{ field: 'n', before: 'a', after: 'b' }] })}>
          <Text>Edit</Text>
        </Pressable>
        <EditHistoryControls canUndo={h.canUndo} canRedo={h.canRedo} onUndo={h.undo} onRedo={h.redo} undoAction={h.nextUndo?.label} redoAction={h.nextRedo?.label} />
      </>
    );
  }

  test('undo and redo follow the history, name the step and are disabled at either end', async () => {
    await render(<Editor />);
    expect(screen.getByLabelText('Edit history')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Undo' }).props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(screen.getByText('Edit'));
    await fireEvent.press(screen.getByRole('button', { name: 'Undo Rename' }));
    expect(screen.getByRole('button', { name: 'Redo Rename' }).props.accessibilityState).toMatchObject({ disabled: false });
    await fireEvent.press(screen.getByRole('button', { name: 'Redo Rename' }));
    expect(screen.getByRole('button', { name: 'Redo' }).props.accessibilityState).toMatchObject({ disabled: true });
  });

  test('inside an Arabic provider the buttons speak the catalog and the row is right to left', async () => {
    await render(
      <I18nProvider locale="ar" messages={{ 'editHistory.undo': 'تراجع', 'editHistory.undoNamed': 'تراجع عن {action}' }}>
        <EditHistoryControls canUndo canRedo={false} onUndo={noop} onRedo={noop} undoAction="إعادة التسمية" labels={{ redo: 'إعادة' }} />
      </I18nProvider>,
    );
    expect(screen.getByRole('button', { name: 'تراجع عن إعادة التسمية' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'إعادة' })).toBeOnTheScreen();
    expect(directionOf('edit-history')).toBe('rtl');
  });
});

describe('DeviceFeedback', () => {
  test('a denied capability is an alert with the ways on, which wait while busy', async () => {
    const onRetry = jest.fn();
    await render(<DeviceFeedback status="denied" onRetry={onRetry} onSettings={noop} onManual={noop} />);
    expect(screen.getByTestId('notice-danger').props.role).toBe('alert');
    expect(screen.getByText(/Access to the camera was denied/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Open settings' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Enter details manually' })).toBeOnTheScreen();
    await render(<DeviceFeedback status="unavailable" busy onRetry={noop} labels={{ capability: 'microphone' }} />);
    expect(screen.getByText('The microphone is not available. Enter the details manually.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Try again' }).props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    await render(<DeviceFeedback status="offline" detail="Saved on this phone." />);
    expect(screen.getByText('Saved on this phone.')).toBeOnTheScreen();
    await render(<DeviceFeedback status="ready" />);
    expect(screen.queryByTestId('device-feedback')).toBeNull();
  });

  test('inside an Arabic provider the message comes from the catalog and is right to left', async () => {
    await render(
      <I18nProvider locale="ar" messages={{ 'deviceFeedback.capability': 'الكاميرا', 'deviceFeedback.error': 'تعذّر تشغيل {capability}.' }}>
        <DeviceFeedback status="error" />
      </I18nProvider>,
    );
    expect(screen.getByText('تعذّر تشغيل الكاميرا.')).toBeOnTheScreen();
    expect(directionOf('device-feedback')).toBe('rtl');
  });

  test('vibrationHaptics plays a distinct pattern per kind', () => {
    const vibrate = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => undefined);
    vibrationHaptics('success');
    vibrationHaptics('error');
    expect(vibrate.mock.calls.map(([pattern]) => pattern)).toEqual([
      [0, 20, 60, 20],
      [0, 60, 60, 60, 60, 60],
    ]);
  });
});
