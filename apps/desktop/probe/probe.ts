// Webview probe for the SSE subscriber (rice-ui-v1 ticket 05). Built into the catalog output as probe.html and
// probe.js by scripts/build-probe.mjs; opened by the Tauri shell through RICE_UI_START_PATH. From the webview's
// own origin (tauri://localhost on macOS, http://tauri.localhost on Windows) it makes the requests a product
// client makes: a bearer-token GET (a CORS preflight for Authorization), a credentialed request, and the real
// `subscribe` over a fetch stream with Last-Event-ID, then reports the outcome to POST /api/v1/probes/echo of the stub
// (which logs it) and writes it into the page. Query: stub (base URL), token, holdMs (default 3000).
import { createProductClient, subscribe } from '@moabualruz/rice-ui-core';

type Step = { name: string; ok: boolean; detail: string };

const q = new URLSearchParams(location.search);
const stub = q.get('stub') ?? 'http://127.0.0.1:8787';
const token = q.get('token') ?? 'good-token';
const holdMs = Number(q.get('holdMs') ?? 3000);
const steps: Step[] = [];
const out = document.getElementById('out') as HTMLElement;

function record(name: string, ok: boolean, detail: string) {
  steps.push({ name, ok, detail });
  out.textContent = steps.map((s) => `${s.ok ? 'PASS' : 'FAIL'} ${s.name}: ${s.detail}`).join('\n');
}

async function bearerGet() {
  try {
    const res = await fetch(`${stub}/api/v1/sessions/current`, { headers: { authorization: `Bearer ${token}` } });
    const body = (await res.json()) as { subject?: string };
    record('bearer GET (preflight for Authorization)', res.status === 200 && body.subject === 'tester', `HTTP ${res.status}`);
  } catch (e) {
    record('bearer GET (preflight for Authorization)', false, String(e));
  }
}

async function productClient() {
  try {
    const client = createProductClient<Record<string, never>>({ baseUrl: stub, getToken: () => token });
    const res = await (client as unknown as { GET(path: string): Promise<{ response: Response; data?: { items: unknown[] } }> }).GET('/api/v1/items');
    record('createProductClient GET with a bearer token', res.response.status === 200 && (res.data?.items.length ?? 0) > 0, `HTTP ${res.response.status}`);
  } catch (e) {
    record('createProductClient GET with a bearer token', false, String(e));
  }
}

async function credentialed() {
  try {
    await fetch(`${stub}/api/v1/probes/echo`, { credentials: 'include' });
    const res = await fetch(`${stub}/api/v1/probes/echo`, { credentials: 'include' });
    const body = (await res.json()) as { cookie: string | null };
    record('credentialed request (cookie round trip)', res.status === 200, `HTTP ${res.status}; cookie sent back: ${body.cookie === null ? 'no' : 'yes'}`);
  } catch (e) {
    record('credentialed request (cookie round trip)', false, String(e));
  }
}

async function stream() {
  let events = 0;
  let firstId = '-';
  let lastId = '-';
  const sub = subscribe(`${stub}/api/v1/events`, {
    getToken: () => token,
    onEvent: (e) => {
      events += 1;
      if (firstId === '-') firstId = e.id ?? '-';
      lastId = e.id ?? '-';
    },
  });
  await new Promise((r) => setTimeout(r, holdMs));
  const state = sub.state;
  const failure = sub.failure ? `${sub.failure.reason}: ${sub.failure.message}` : '-';
  sub.close();
  record(
    'subscribe over a fetch stream (bearer, streamed body)',
    state === 'open' && events >= 2,
    `state ${state}; ${events} events in ${holdMs} ms; ids ${firstId}..${lastId}; failure ${failure}`,
  );
  // Resume: a second subscription starting at the last id must receive only newer events.
  let resumed = 0;
  let firstResumed = Number.POSITIVE_INFINITY;
  const sub2 = subscribe(`${stub}/api/v1/events`, {
    getToken: () => token,
    lastEventId: lastId,
    onEvent: (e) => {
      resumed += 1;
      firstResumed = Math.min(firstResumed, Number(e.id));
    },
  });
  await new Promise((r) => setTimeout(r, 1500));
  sub2.close();
  record(
    'resume with Last-Event-ID',
    resumed >= 1 && firstResumed > Number(lastId),
    `${resumed} events, first id ${Number.isFinite(firstResumed) ? firstResumed : '-'} after ${lastId}`,
  );
}

async function main() {
  record('origin', true, `${location.origin}; ${navigator.userAgent}`);
  await bearerGet();
  await productClient();
  await credentialed();
  await stream();
  const ok = steps.every((s) => s.ok);
  out.textContent = `${ok ? 'PROBE PASS' : 'PROBE FAIL'}\n${out.textContent}`;
  document.title = ok ? 'probe pass' : 'probe fail';
  await fetch(`${stub}/api/v1/probes/echo`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ probe: 'rice-ui-sse', ok, origin: location.origin, steps }),
  }).catch(() => undefined);
}

void main();
