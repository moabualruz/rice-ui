import { type Activity, type SseEvent, type SseFailure, type SseState, subscribe, useLive } from '@moabualruz/rice-ui-core';
import { Button, useTheme } from '@moabualruz/rice-ui-native';
import { fetch as expoFetch } from 'expo/fetch';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, ScrollView, Text, View } from 'react-native';

// Device proof of the SSE subscriber (rice-ui-v1 ticket 05): subscribes to packages/core/test/serve-live-stub.ts
// with an injected streaming fetch (expo/fetch) or with the global React Native fetch, and shows what arrived.
// The iOS simulator reaches the host as localhost; the Android emulator as 10.0.2.2.
export const STUB_BASE = `http://${Platform.OS === 'android' ? '10.0.2.2' : 'localhost'}:8787`;

const appStateActivity: Activity = {
  isActive: () => AppState.currentState === 'active',
  subscribe(listener) {
    const sub = AppState.addEventListener('change', listener);
    return () => sub.remove();
  },
};

type Which = 'expo' | 'global';
type Stats = { state: SseState; events: number; lastId: string; lastSeq: number; gaps: number; reconnects: number; failure: string };
const EMPTY: Stats = { state: 'connecting', events: 0, lastId: '-', lastSeq: 0, gaps: 0, reconnects: 0, failure: '-' };

function describe(f: SseFailure | undefined): string {
  return f ? `${f.reason}${f.status ? ` ${f.status}` : ''}: ${f.message}` : '-';
}

export function LiveScreen() {
  const t = useTheme();
  const [which, setWhich] = useState<Which>('expo');
  const [stats, setStats] = useState<Stats>(EMPTY);
  const seen = useRef({ lastSeq: 0, gaps: 0, events: 0, reconnects: 0 });

  useEffect(() => {
    seen.current = { lastSeq: 0, gaps: 0, events: 0, reconnects: 0 };
    setStats(EMPTY);
    const sub = subscribe(`${STUB_BASE}/api/v1/events`, {
      getToken: () => 'good-token',
      fetch: which === 'expo' ? (expoFetch as unknown as (url: string, init: RequestInit) => Promise<Response>) : undefined,
      backoff: { initialMs: 300, maxMs: 2000 },
      heartbeatTimeoutMs: 15000,
      onEvent: (e: SseEvent) => {
        const seq = (JSON.parse(e.data) as { seq: number }).seq;
        const s = seen.current;
        if (s.lastSeq && seq !== s.lastSeq + 1) s.gaps += 1;
        s.lastSeq = seq;
        s.events += 1;
        setStats((p) => ({ ...p, events: s.events, lastId: e.id ?? '-', lastSeq: seq, gaps: s.gaps, reconnects: s.reconnects }));
      },
      onStateChange: (state, failure) => {
        if (state === 'reconnecting') seen.current.reconnects += 1;
        setStats((p) => ({ ...p, state, reconnects: seen.current.reconnects, failure: describe(failure) }));
      },
    });
    return () => sub.close();
  }, [which]);

  // The hook: a keep-alive load of the items route that refetches on every stream event.
  const loads = useRef(0);
  const live = useLive(
    async () => {
      loads.current += 1;
      const res = await expoFetch(`${STUB_BASE}/api/v1/items`);
      return ((await res.json()) as { items: unknown[] }).items.length;
    },
    [],
    {
      url: `${STUB_BASE}/api/v1/events`,
      stream: { getToken: () => 'good-token', fetch: expoFetch as unknown as (url: string, init: RequestInit) => Promise<Response>, backoff: { initialMs: 300, maxMs: 2000 } },
      activity: appStateActivity,
      isRelevant: (e) => Number((JSON.parse(e.data) as { seq: number }).seq) % 10 === 0,
    },
  );

  const line = { color: t.fg, fontSize: t.fs3 } as const;
  return (
    <ScrollView contentContainerStyle={{ padding: t.sp6, gap: t.sp4 }} style={{ backgroundColor: t.bg }}>
      <Text role="heading" style={{ color: t.fg, fontSize: t.fs5, fontWeight: '700' }}>
        Live proof
      </Text>
      <View style={{ flexDirection: 'row', gap: t.sp4 }}>
        <Button variant={which === 'expo' ? 'primary' : 'default'} onPress={() => setWhich('expo')}>
          expo/fetch
        </Button>
        <Button variant={which === 'global' ? 'primary' : 'default'} onPress={() => setWhich('global')}>
          global fetch
        </Button>
      </View>
      <Text style={line}>{`target: ${STUB_BASE}; platform ${Platform.OS} ${String(Platform.Version)}`}</Text>
      <Text testID="live-fetch" style={line}>{`fetch: ${which}`}</Text>
      <Text testID="live-state" style={line}>{`state: ${stats.state}`}</Text>
      <Text testID="live-events" style={line}>{`events: ${stats.events}`}</Text>
      <Text testID="live-last" style={line}>{`last id: ${stats.lastId}; last seq: ${stats.lastSeq}`}</Text>
      <Text testID="live-gaps" style={line}>{`gaps: ${stats.gaps}; reconnects: ${stats.reconnects}`}</Text>
      <Text testID="live-failure" style={line}>{`failure: ${stats.failure}`}</Text>
      <Text role="heading" style={{ color: t.fg, fontSize: t.fs4, fontWeight: '700' }}>
        useLive (expo/fetch, refetch on every tenth event)
      </Text>
      <Text testID="live-hook" style={line}>{`mode ${live.mode}; state ${live.state}; stale ${String(live.stale)}; items ${live.data ?? '-'}; loads ${loads.current}`}</Text>
    </ScrollView>
  );
}
