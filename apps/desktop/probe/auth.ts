import { createTauriTokenStore } from '@moabualruz/rice-ui-core';
import { invoke } from '@tauri-apps/api/core';

async function main() {
  const stub = new URL(new URLSearchParams(location.search).get('stub') ?? 'http://127.0.0.1:8788');
  if (stub.protocol !== 'http:' || stub.hostname !== '127.0.0.1' || stub.username || stub.password || stub.search || stub.hash) {
    throw new Error('invalid proof endpoint');
  }
  const results = { absent: false, stored: false, replaced: false, cleared: false, idempotent: false, invalidAccount: false, ok: false };
  const store = createTauriTokenStore(invoke, `public-proof-${crypto.randomUUID()}`);
  try {
    results.absent = (await store.get()) === null;
    await store.set('public-nonsecret-proof-value');
    results.stored = (await store.get()) === 'public-nonsecret-proof-value';
    await store.set('public-nonsecret-proof-replacement');
    results.replaced = (await store.get()) === 'public-nonsecret-proof-replacement';
    try {
      await invoke('session_store_get', { account: 'not/allowed' });
    } catch (error) {
      results.invalidAccount = error === 'session-storage-account';
    }
  } catch {
    // Only booleans leave the native proof: backend details and values never enter its report.
  } finally {
    try {
      await store.clear();
      results.cleared = (await store.get()) === null;
      await store.clear();
      results.idempotent = (await store.get()) === null;
    } catch {
      results.cleared = false;
    }
  }
  results.ok = Object.entries(results).every(([key, value]) => key === 'ok' || value);
  const output = document.getElementById('out');
  if (output) output.textContent = JSON.stringify(results);
  await fetch(new URL('/report', stub), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(results) });
}
void main();
