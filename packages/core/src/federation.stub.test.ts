// @vitest-environment node
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { expect, test } from 'vitest';

import { ApiError } from './client';
import { federationRows } from './federation';
import { type FederationRead, loadFederationPanel } from './useFederationPanel';

const binary = process.env.RICE_FEDERATION_STUB;
const contracts = process.env.RICE_CONTRACTS_ROOT;
const modes = [
  ['ok', 'ok'],
  ['outage', 'unavailable'],
  ['stale-epoch', 'stale'],
  ['revoked', 'denied'],
  ['partial', 'stale'],
  ['version-mismatch', 'unsupported-version'],
] as const;

test.skipIf(!binary || !contracts).each(modes)('real family stub %s produces %s without a write', async (mode, expected) => {
  if (!binary || !contracts) throw new Error('stub-inputs-required');
  const token = 'disposable-federation-panel-test';
  const child = spawn(binary, ['--surface', 'federation', '--product', 'review', '--mode', mode, '--contracts', contracts, '--token-stdin'], { stdio: ['pipe', 'pipe', 'pipe'] });
  child.stdin.end(`${token}\n`);
  child.stderr.resume();
  const closed = once(child, 'close');
  try {
    const base = await new Promise<string>((resolve, reject) => {
      let buffer = '';
      const timer = setTimeout(() => reject(new Error('stub-start-timeout')), 4000);
      child.once('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.once('exit', () => {
        clearTimeout(timer);
        reject(new Error('stub-start-exited'));
      });
      child.stdout.on('data', (chunk) => {
        buffer += String(chunk);
        if (!buffer.includes('\n')) return;
        clearTimeout(timer);
        try {
          const address = JSON.parse(buffer.split('\n')[0]).listening;
          if (!/^127\.0\.0\.1:[0-9]+$/u.test(address)) throw new Error('invalid-stub-address');
          resolve(`http://${address}`);
        } catch (error) {
          reject(error);
        }
      });
    });
    const calls: string[] = [];
    const read: FederationRead = async (request) => {
      calls.push(`${request.method} ${request.path}`);
      const url = new URL(request.path, base);
      if (request.path === '/api/v1/panel') url.searchParams.set('project', request.project);
      const response = await fetch(url, { method: request.method, headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(4000) });
      if (!response.ok) throw new ApiError(response.status);
      return response.json();
    };
    const operation = loadFederationPanel(read, 'proj-stub-fixture', 7);
    if (mode === 'ok' || mode === 'partial') {
      const panel = await operation;
      const rows = federationRows(panel);
      expect(rows.length).toBeGreaterThan(0);
      expect(rows[0]?.state).toBe(expected);
      if (mode === 'partial') expect(rows[0]?.partial?.reason).toBe('scope-filtered');
    } else {
      await expect(operation).rejects.toMatchObject(expected === 'denied' ? { status: 403 } : expected === 'unavailable' ? { status: 503 } : { state: expected });
    }
    expect(calls.every((call) => call.startsWith('GET '))).toBe(true);
    expect(calls.some((call) => call.includes('/apply'))).toBe(false);
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    const timer = setTimeout(() => child.kill('SIGKILL'), 2000);
    try {
      await closed;
    } finally {
      clearTimeout(timer);
    }
  }
});
