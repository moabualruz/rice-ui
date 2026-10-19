import { readFileSync } from 'node:fs';
import { act, renderHook, waitFor } from '@testing-library/react';
import * as React from 'react';
import * as ts from 'typescript';
import { afterEach, expect, test, vi } from 'vitest';
import { createProductClient } from './client';
import { subscribe } from './sse';

const source = readFileSync(`${process.cwd()}/../../fixtures/adoption/shared/useItems.ts`, 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const fixtureExports: { useItems?: (baseUrl: string, fetch?: typeof globalThis.fetch) => { rows: unknown[]; live: string; error: string } } = {};
new Function('require', 'exports', compiled)((name: string) => {
  if (name === 'react') return React;
  if (name === '@moabualruz/rice-ui-core') return { createProductClient, subscribe };
  throw new Error(`unexpected fixture dependency: ${name}`);
}, fixtureExports);
const useItems = fixtureExports.useItems;
if (!useItems) throw new Error('actual fixture hook missing');

const timeout = Number(process.env.RICE_UI_TEST_TIMEOUT_MS) || 30_000;
const until = (assertion: () => void) => waitFor(assertion, { timeout });
const rows = (name: string) => [{ id: 'item-1', name }];
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
afterEach(() => vi.unstubAllGlobals());

function transport() {
  const attempts: { resolve: (response: Response) => void; signal: AbortSignal }[] = [];
  const streams = new Set<ReadableStreamDefaultController<Uint8Array>>();
  const fetch = vi.fn((url: string, init: RequestInit) => {
    expect(url).toBe('https://product.test/api/v1/events');
    const signal = init.signal as AbortSignal;
    return new Promise<Response>((resolve, reject) => {
      attempts.push({ resolve, signal });
      signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    });
  });
  return {
    attempts,
    fetch,
    streams,
    open(index: number) {
      const attempt = attempts[index];
      attempt.resolve(
        new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              streams.add(controller);
              controller.enqueue(new TextEncoder().encode(': connected\n\n'));
              attempt.signal.addEventListener(
                'abort',
                () => {
                  if (streams.delete(controller)) controller.close();
                },
                { once: true },
              );
            },
            cancel() {
              streams.clear();
            },
          }),
          { headers: { 'content-type': 'text/event-stream' } },
        ),
      );
    },
    disconnect() {
      for (const controller of streams) controller.close();
      streams.clear();
    },
  };
}

function inventory() {
  let current = rows('before');
  const get = vi.fn((input: Request) => {
    expect(input.url).toBe('https://product.test/api/v1/items');
    return Promise.resolve(json(current));
  });
  vi.stubGlobal('fetch', get);
  return {
    get,
    mutate: (name: string) => {
      current = rows(name);
    },
  };
}

test(
  'the adoption hook reloads mutations missed during a held disconnect when SSE reopens without replay',
  async () => {
    const product = inventory();
    const wire = transport();
    const hook = renderHook(() => useItems('https://product.test', wire.fetch as typeof fetch));
    try {
      await until(() => expect(hook.result.current.rows).toEqual(rows('before')));
      await until(() => expect(wire.attempts).toHaveLength(1));
      await act(async () => wire.open(0));
      await until(() => expect(hook.result.current.live).toBe('open'));
      await act(async () => wire.disconnect());
      await until(() => expect(hook.result.current.live).toBe('reconnecting'));
      await until(() => expect(wire.attempts).toHaveLength(2));
      expect(wire.streams.size).toBe(0);
      product.mutate('changed while disconnected');
      const beforeReopen = product.get.mock.calls.length;
      await act(async () => wire.open(1));
      await until(() => expect(hook.result.current.live).toBe('open'));
      await until(() => expect(hook.result.current.rows).toEqual(rows('changed while disconnected')));
      expect(product.get).toHaveBeenCalledTimes(beforeReopen + 1);
      expect(hook.result.current.error).toBe('');
    } finally {
      hook.unmount();
      wire.disconnect();
    }
  },
  timeout,
);

test(
  'the adoption hook reconciles a mutation between the initial GET and first stream registration',
  async () => {
    const product = inventory();
    const wire = transport();
    const hook = renderHook(() => useItems('https://product.test', wire.fetch as typeof fetch));
    try {
      await until(() => expect(hook.result.current.rows).toEqual(rows('before')));
      await until(() => expect(wire.attempts).toHaveLength(1));
      expect(wire.streams.size).toBe(0);
      expect(product.get).toHaveBeenCalledTimes(1);
      product.mutate('changed before subscription');
      await act(async () => wire.open(0));
      await until(() => expect(hook.result.current.live).toBe('open'));
      await until(() => expect(hook.result.current.rows).toEqual(rows('changed before subscription')));
      expect(product.get).toHaveBeenCalledTimes(2);
    } finally {
      hook.unmount();
      wire.disconnect();
    }
  },
  timeout,
);

test(
  'an open-triggered snapshot retains the current request fence when the initial GET settles late',
  async () => {
    const pending: ((response: Response) => void)[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>((resolve) => pending.push(resolve))),
    );
    const wire = transport();
    const hook = renderHook(() => useItems('https://product.test', wire.fetch as typeof fetch));
    try {
      await until(() => expect(pending).toHaveLength(1));
      await until(() => expect(wire.attempts).toHaveLength(1));
      await act(async () => wire.open(0));
      await until(() => expect(pending).toHaveLength(2));
      await act(async () => pending[1](json(rows('open snapshot'))));
      expect(hook.result.current.rows).toEqual(rows('open snapshot'));
      await act(async () => pending[0](json(rows('obsolete initial snapshot'))));
      expect(hook.result.current.rows).toEqual(rows('open snapshot'));
    } finally {
      hook.unmount();
      wire.disconnect();
    }
  },
  timeout,
);

test(
  'reopen clears a prior request error and unmount aborts its stream and snapshot request',
  async () => {
    const product = inventory();
    product.get.mockImplementation(() => Promise.resolve(json({}, 400)));
    const wire = transport();
    const hook = renderHook(() => useItems('https://product.test', wire.fetch as typeof fetch));
    let finish: ((response: Response) => void) | undefined;
    let signal: AbortSignal | undefined;
    try {
      await until(() => expect(hook.result.current.error).toBe('Product request failed'));
      await until(() => expect(wire.attempts).toHaveLength(1));
      product.get.mockImplementation(() => Promise.resolve(json(rows('recovered on open'))));
      await act(async () => wire.open(0));
      await until(() => expect(hook.result.current.rows).toEqual(rows('recovered on open')));
      expect(hook.result.current.error).toBe('');
      await act(async () => wire.disconnect());
      await until(() => expect(wire.attempts).toHaveLength(2));
      product.get.mockImplementation((input: Request) => {
        signal = input.signal;
        return new Promise<Response>((resolve) => {
          finish = resolve;
        });
      });
      await act(async () => wire.open(1));
      await until(() => expect(finish).toBeDefined());
      hook.unmount();
      expect(signal?.aborted).toBe(true);
      expect(wire.attempts[1].signal.aborted).toBe(true);
      expect(wire.streams.size).toBe(0);
      await act(async () => finish?.(json(rows('late after unmount'))));
      expect(hook.result.current.rows).toEqual(rows('recovered on open'));
    } finally {
      hook.unmount();
      wire.disconnect();
    }
  },
  timeout,
);
