import { createExpoTokenStore } from '@moabualruz/rice-ui-core';
import { Button, useTheme } from '@moabualruz/rice-ui-native';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type NativeProbeCase, type NativeProbeResult, probeFetch, runNativeProbeCase } from './family-client-probe';

const host = Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1';
const baseUrl = `http://${host}:8798`;
const reportsUrl = `http://${host}:18798`;
const cases: NativeProbeCase[] = ['replay', 'blocked', 'expired', 'revoked', 'stale-cursor', 'held-revoke'];

export function FamilyClientScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const running = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const [status, setStatus] = useState('ready');
  const [phase, setPhase] = useState('ready');
  const [report, setReport] = useState('');
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      running.current?.abort();
    };
  }, []);
  async function run() {
    if (running.current) return;
    const controller = new AbortController();
    running.current = controller;
    setStatus('running');
    setPhase('fixture');
    const store = createExpoTokenStore(SecureStore, `family-client-${Crypto.randomUUID()}`);
    const version = Platform.constants.reactNativeVersion;
    const results: {
      platform: string;
      osVersion: string;
      reactNativeVersion: string;
      baseUrl: string;
      fixtureSha: string;
      transportVersion: string;
      secureStore: boolean;
      cleared: boolean;
      cases: NativeProbeResult[];
      ok: boolean;
      phase: string;
    } = {
      platform: Platform.OS,
      osVersion: String(Platform.Version),
      reactNativeVersion: `${version.major}.${version.minor}.${version.patch}`,
      baseUrl,
      fixtureSha: '',
      transportVersion: 'react-native-sse@1.2.1',
      secureStore: false,
      cleared: false,
      cases: [],
      ok: false,
      phase: 'fixture',
    };
    try {
      const response = await probeFetch(`${reportsUrl}/fixture`, {}, controller.signal);
      if (response.status !== 200) throw new Error('probe-fixture-status');
      const fixture = (await response.json()) as {
        token: string;
        fixtureSha: string;
      };
      if (typeof fixture.token !== 'string' || !fixture.token || !/^[a-f0-9]{40}$/.test(fixture.fixtureSha)) throw new Error('probe-fixture-contract');
      results.fixtureSha = fixture.fixtureSha;
      await store.set(fixture.token);
      const token = await store.get();
      if (token !== fixture.token) throw new Error('probe-secure-store');
      results.secureStore = true;
      for (const name of cases) {
        results.phase = name;
        if (mounted.current) setPhase(name);
        results.cases.push(await runNativeProbeCase(baseUrl, token, name, controller.signal));
      }
      results.ok = results.cases.length === cases.length && results.cases.every((result) => result.cleaned);
    } catch {
      results.ok = false;
    } finally {
      try {
        await store.clear();
        results.cleared = (await store.get()) === null;
      } catch {
        results.cleared = false;
      }
    }
    results.ok = results.ok && results.secureStore && results.cleared;
    const body = JSON.stringify(results);
    if (mounted.current) {
      setReport(body);
      setStatus(results.ok ? 'passed' : 'failed');
    }
    try {
      const response = await probeFetch(`${reportsUrl}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      if (response.status !== 204 && mounted.current) setStatus('report-failed');
    } catch {
      if (mounted.current) setStatus('report-failed');
    } finally {
      running.current = null;
    }
  }
  return (
    <ScrollView
      contentContainerStyle={{
        padding: theme.sp6,
        paddingTop: insets.top + theme.sp6,
        paddingBottom: insets.bottom + theme.sp6,
        gap: theme.sp4,
      }}
      style={{ backgroundColor: theme.bg }}
    >
      <Text role="heading" style={{ color: theme.fg, fontSize: theme.fs5 }}>
        Family client proof
      </Text>
      <Button disabled={status === 'running'} onPress={() => void run()}>
        Run family client proof
      </Button>
      <Text testID="family-status" style={{ color: theme.fg }}>{`Family client ${status}`}</Text>
      <Text testID="family-phase" style={{ color: theme.fg }}>{`phase ${phase}`}</Text>
      <Text testID="family-report" style={{ color: theme.fg }}>
        {report}
      </Text>
    </ScrollView>
  );
}
