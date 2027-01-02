import { act, renderHook } from '@testing-library/react-native';
import { createElement, useEffect } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { createRoot } from 'test-renderer';

import { type AnnounceOptions, useAnnounceError, useAnnounceStatus } from './announce';

const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);

// React replays effects on mount only under a strict root; a StrictMode element inside an ordinary root does not.
async function renderStrictHook<P>(hook: (props: P) => void, initialProps: P) {
  const effects: string[] = [];
  function Probe({ props }: { props: P }) {
    hook(props);
    useEffect(() => {
      effects.push('on');
      return () => {
        effects.push('off');
      };
    }, []);
    return null;
  }
  const root = createRoot({ isStrictMode: true });
  const rerender = (props: P) =>
    act(async () => {
      root.render(createElement(Probe, { props }));
    });
  await rerender(initialProps);
  expect(effects).toEqual(['on', 'off', 'on']);
  return { rerender, unmount: () => act(async () => root.unmount()) };
}

type ErrorProps = { error: string | null | undefined; prefix: string; options?: AnnounceOptions };
type StatusProps = { message: string | null | undefined; action?: string | number; options?: AnnounceOptions };

beforeEach(() => {
  Platform.OS = 'ios';
  announce.mockClear();
});

afterEach(() => {
  Platform.OS = 'ios';
  announce.mockClear();
  jest.useRealTimers();
});

describe('useAnnounceError', () => {
  test('announces on iOS when error appears or changes, not when unchanged or on Android', async () => {
    const { rerender, unmount } = await renderHook((props: ErrorProps) => useAnnounceError(props.error, props.prefix, props.options), {
      initialProps: { error: undefined, prefix: 'Email' },
    });
    expect(announce).not.toHaveBeenCalled();

    await rerender({ error: 'Required', prefix: 'Email' });
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenLastCalledWith('Email: Required');

    await rerender({ error: 'Required', prefix: 'Email' });
    await rerender({ error: 'Required', prefix: 'Work email' });
    expect(announce).toHaveBeenCalledTimes(1);

    await rerender({ error: 'Invalid', prefix: 'Work email' });
    expect(announce).toHaveBeenCalledTimes(2);
    expect(announce).toHaveBeenLastCalledWith('Work email: Invalid');

    await rerender({ error: undefined, prefix: 'Work email' });
    await rerender({ error: 'Invalid', prefix: 'Work email' });
    expect(announce).toHaveBeenCalledTimes(3);

    Platform.OS = 'android';
    await rerender({ error: 'Too long', prefix: 'Work email' });
    expect(announce).toHaveBeenCalledTimes(3);
    await unmount();
  });

  test('respects announceInitial: false on mount', async () => {
    const { rerender, unmount } = await renderHook((props: ErrorProps) => useAnnounceError(props.error, props.prefix, props.options), {
      initialProps: { error: 'Required', prefix: 'Email', options: { announceInitial: false } },
    });
    expect(announce).not.toHaveBeenCalled();

    await rerender({ error: 'Invalid', prefix: 'Email', options: { announceInitial: false } });
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenLastCalledWith('Email: Invalid');
    await unmount();
  });

  test('gates by active and honors standing when becoming active on iOS only', async () => {
    const standingOn = await renderHook((props: ErrorProps) => useAnnounceError(props.error, props.prefix, props.options), {
      initialProps: { error: 'Required', prefix: 'Email', options: { active: false, standing: true } },
    });
    expect(announce).not.toHaveBeenCalled();

    await standingOn.rerender({ error: 'Required', prefix: 'Email', options: { active: true, standing: true } });
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenLastCalledWith('Email: Required');
    await standingOn.unmount();

    const standingOff = await renderHook((props: ErrorProps) => useAnnounceError(props.error, props.prefix, props.options), {
      initialProps: { error: 'Required', prefix: 'Email', options: { active: false, standing: false } },
    });
    await standingOff.rerender({ error: 'Required', prefix: 'Email', options: { active: true, standing: false } });
    expect(announce).toHaveBeenCalledTimes(1);

    await standingOff.rerender({ error: 'Invalid', prefix: 'Email', options: { active: true, standing: false } });
    expect(announce).toHaveBeenCalledTimes(2);
    await standingOff.unmount();

    Platform.OS = 'android';
    const androidStanding = await renderHook((props: ErrorProps) => useAnnounceError(props.error, props.prefix, props.options), {
      initialProps: { error: 'Required', prefix: 'Email', options: { active: false, standing: true } },
    });
    await androidStanding.rerender({ error: 'Required', prefix: 'Email', options: { active: true, standing: true } });
    expect(announce).toHaveBeenCalledTimes(2);
    await androidStanding.unmount();
  });

  test('coalesces rapid changes with settleMs and cancels on clear, deactivate or unmount', async () => {
    jest.useFakeTimers();
    const h = await renderHook((props: ErrorProps) => useAnnounceError(props.error, props.prefix, props.options), {
      initialProps: { error: 'A', prefix: 'Code', options: { settleMs: 250 } },
    });
    await jest.advanceTimersByTimeAsync(100);
    await h.rerender({ error: 'B', prefix: 'Code', options: { settleMs: 250 } });
    await jest.advanceTimersByTimeAsync(249);
    expect(announce).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenLastCalledWith('Code: B');

    await h.rerender({ error: 'C', prefix: 'Code', options: { settleMs: 250 } });
    await jest.advanceTimersByTimeAsync(100);
    await h.rerender({ error: undefined, prefix: 'Code', options: { settleMs: 250 } });
    await jest.advanceTimersByTimeAsync(300);
    expect(announce).toHaveBeenCalledTimes(1);

    await h.rerender({ error: 'D', prefix: 'Code', options: { settleMs: 250 } });
    await jest.advanceTimersByTimeAsync(100);
    await h.rerender({ error: 'D', prefix: 'Code', options: { active: false, settleMs: 250 } });
    await jest.advanceTimersByTimeAsync(300);
    expect(announce).toHaveBeenCalledTimes(1);

    await h.rerender({ error: 'E', prefix: 'Code', options: { active: true, settleMs: 250 } });
    await h.unmount();
    await jest.advanceTimersByTimeAsync(300);
    expect(announce).toHaveBeenCalledTimes(1);
  });

  test('Strict Mode replays a canceled delayed initial announcement once and stays silent after unmount', async () => {
    jest.useFakeTimers();
    const h = await renderStrictHook((props: ErrorProps) => useAnnounceError(props.error, props.prefix, props.options), {
      error: 'Required',
      prefix: 'Email',
      options: { settleMs: 250 },
    });
    await jest.advanceTimersByTimeAsync(249);
    expect(announce).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenLastCalledWith('Email: Required');

    await jest.advanceTimersByTimeAsync(1000);
    expect(announce).toHaveBeenCalledTimes(1);

    await h.rerender({ error: 'Invalid', prefix: 'Email', options: { settleMs: 250 } });
    await h.unmount();
    await jest.advanceTimersByTimeAsync(1000);
    expect(announce).toHaveBeenCalledTimes(1);
  });
});

test('a settling error is spoken with the field name of that moment', async () => {
  jest.useFakeTimers();
  const options = { settleMs: 250 };
  const h = await renderHook((props: ErrorProps) => useAnnounceError(props.error, props.prefix, props.options), { initialProps: { error: 'Required', prefix: 'Email', options } });
  await h.rerender({ error: 'Required', prefix: 'Work email', options });
  await jest.advanceTimersByTimeAsync(250);
  expect(announce.mock.calls).toEqual([['Work email: Required']]);
  await h.unmount();
});

describe('useAnnounceStatus', () => {
  test('preserves VoiceOver, TalkBack and equal-message action semantics', async () => {
    const ios = await renderHook((props: StatusProps) => useAnnounceStatus(props.message, props.action, props.options), { initialProps: { message: 'Saved', action: 1 } });
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenLastCalledWith('Saved');

    await ios.rerender({ message: 'Saved', action: 1 });
    expect(announce).toHaveBeenCalledTimes(1);

    await ios.rerender({ message: 'Saved', action: 2 });
    expect(announce).toHaveBeenCalledTimes(2);

    await ios.rerender({ message: '', action: 3 });
    await ios.rerender({ message: 'Saved', action: 3 });
    expect(announce).toHaveBeenCalledTimes(3);
    await ios.unmount();

    Platform.OS = 'android';
    announce.mockClear();
    const android = await renderHook((props: StatusProps) => useAnnounceStatus(props.message, props.action, props.options), { initialProps: { message: 'Saved', action: 1 } });
    expect(announce).not.toHaveBeenCalled();

    await android.rerender({ message: 'Saved', action: 2 });
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenLastCalledWith('Saved');

    await android.rerender({ message: '', action: 3 });
    await android.rerender({ message: 'Saved', action: 3 });
    expect(announce).toHaveBeenCalledTimes(1);
    await android.unmount();
  });

  test('Strict Mode replays a canceled delayed initial announcement once and stays silent after unmount', async () => {
    jest.useFakeTimers();
    const h = await renderStrictHook((props: StatusProps) => useAnnounceStatus(props.message, props.action, props.options), {
      message: 'Saved',
      action: 1,
      options: { settleMs: 250 },
    });
    await jest.advanceTimersByTimeAsync(249);
    expect(announce).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenLastCalledWith('Saved');

    await jest.advanceTimersByTimeAsync(1000);
    expect(announce).toHaveBeenCalledTimes(1);

    await h.rerender({ message: 'Ready', action: 2, options: { settleMs: 250 } });
    await h.unmount();
    await jest.advanceTimersByTimeAsync(1000);
    expect(announce).toHaveBeenCalledTimes(1);
  });

  test('supports announceInitial, active, standing and settleMs without breaking equal-message actions', async () => {
    const h = await renderHook((props: StatusProps) => useAnnounceStatus(props.message, props.action, props.options), {
      initialProps: { message: 'Ready', action: 1, options: { announceInitial: false } },
    });
    expect(announce).not.toHaveBeenCalled();

    Platform.OS = 'android';
    await h.rerender({ message: 'Ready', action: 2, options: { announceInitial: false } });
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenLastCalledWith('Ready');
    await h.unmount();

    Platform.OS = 'ios';
    announce.mockClear();
    jest.useFakeTimers();
    const gated = await renderHook((props: StatusProps) => useAnnounceStatus(props.message, props.action, props.options), {
      initialProps: { message: '3 matches', action: 0, options: { active: false, standing: false, settleMs: 200 } },
    });
    await gated.rerender({ message: '3 matches', action: 0, options: { active: true, standing: false, settleMs: 200 } });
    await jest.advanceTimersByTimeAsync(250);
    expect(announce).not.toHaveBeenCalled();

    await gated.rerender({ message: '2 matches', action: 0, options: { active: true, standing: false, settleMs: 200 } });
    await jest.advanceTimersByTimeAsync(100);
    await gated.rerender({ message: '1 match', action: 0, options: { active: true, standing: false, settleMs: 200 } });
    await jest.advanceTimersByTimeAsync(200);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenLastCalledWith('1 match');
    await gated.unmount();
  });
});
