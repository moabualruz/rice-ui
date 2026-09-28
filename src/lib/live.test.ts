import { describe, expect, test } from 'vitest';

import type { WatchMessage } from './api';
import { canSkipEventReload, isConfigSourcesEvent } from './live';

const message = (kind: string, changes?: WatchMessage['changes']): WatchMessage => ({
  schemaVersion: 1,
  cursor: 1,
  id: 1,
  ts: '2026-09-26T10:00:00Z',
  kind,
  summary: kind,
  changes,
});

const ui = { view: 'frontier', drawerOpen: false, paletteOpen: false, selectedId: 'issue/1', selectedKind: 'Issue' };

describe('push-first event refresh', () => {
  test('reconciles a value-free title invalidation on ordinary views', () => {
    expect(canSkipEventReload(message('title_update'), ui)).toBe(false);
  });

  test('reconciles a replayed title_update after its unsafe historical diff was stripped', () => {
    const replay = { ...message('title_update'), changes: undefined };
    expect(canSkipEventReload(replay, ui)).toBe(false);
  });

  test.each([
    { view: 'search', drawerOpen: false, paletteOpen: false },
    { view: 'frontier', drawerOpen: true, paletteOpen: false },
    { view: 'frontier', drawerOpen: false, paletteOpen: true },
  ])('keeps automatic reconciliation for search or overlay state: $view', (ui) => {
    expect(canSkipEventReload(message('title_update'), ui)).toBe(false);
  });

  test('Activity reconciles title invalidations because event payloads omit title text', () => {
    expect(canSkipEventReload(message('title_update'), { ...ui, view: 'activity' })).toBe(false);
  });

  test('keeps automatic reconciliation for other event kinds', () => {
    expect(canSkipEventReload(message('set-status'), ui)).toBe(false);
  });

  test.each(['source_status', 'forge_rates', 'forge_hits'])('routes %s to Config source health', (kind) => {
    expect(isConfigSourcesEvent(message(kind))).toBe(true);
    expect(canSkipEventReload(message(kind), ui)).toBe(false);
  });

  test('routes a statistics snapshot to the dashboard series subscriber', () => {
    expect(canSkipEventReload(message('stats_snapshot'), ui)).toBe(true);
  });

  test('skips reload for a complete unselected machine gauge delta', () => {
    const event = message('machine_health', {
      'machine/1': {
        'health.cpu': { old: 0.2, new: 0.3 },
        'healthObservedAt.cpu': { old: 't0', new: 't1' },
      },
    });
    expect(canSkipEventReload(event, ui)).toBe(true);
  });

  test.each([
    ['status delta', message('machine_health', { 'machine/1': { 'health.cpu': { old: 0.2, new: 0.3 }, status: { old: 'up', new: 'down' } } }), ui],
    ['missing payload', message('machine_health'), ui],
    ['selected machine', message('machine_health', { 'machine/1': { 'health.cpu': { old: 0.2, new: 0.3 } } }), { ...ui, selectedId: 'machine/1', selectedKind: 'Machine' }],
    ['open drawer', message('machine_health', { 'machine/1': { 'health.cpu': { old: 0.2, new: 0.3 } } }), { ...ui, drawerOpen: true }],
    ['mixed unrelated field', message('machine_health', { 'machine/1': { 'health.cpu': { old: 0.2, new: 0.3 }, title: { old: 'old', new: 'new' } } }), ui],
    ['unbounded health value', message('machine_health', { 'machine/1': { 'health.cpu': { old: {}, new: 0.3 } } }), ui],
    ['oversized timestamp', message('machine_health', { 'machine/1': { 'healthObservedAt.cpu': { old: null, new: 'x'.repeat(65) } } }), ui],
  ])('keeps reconciliation for a machine-health %s', (_reason, event, currentUi) => {
    expect(canSkipEventReload(event, currentUi)).toBe(false);
  });
});
