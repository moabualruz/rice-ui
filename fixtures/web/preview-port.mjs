export function previewPort(pid) {
  const port = 4179 + (pid % 200);
  return port >= 4190 ? port + 1 : port;
}

/**
 * waitForPreview polls url until it answers OK. A loaded CI runner can take far longer than ten seconds to start
 * `vite preview`, so the wait is bounded by time, not by a short retry count. It fails at once when the preview process
 * exits, and with the reason when the time runs out, instead of letting the next fetch fail with ECONNREFUSED.
 */
export async function waitForPreview(url, child, { timeoutMs = 120_000, intervalMs = 250, fetchImpl = fetch } = {}) {
  let exited = null;
  const onExit = (code, signal) => {
    exited = `the preview process exited (code ${code}, signal ${signal}) before it answered`;
  };
  child?.once?.('exit', onExit);
  try {
    const deadline = Date.now() + timeoutMs;
    let last = 'no attempt';
    while (Date.now() < deadline) {
      if (exited) throw new Error(`web fixture: ${exited}`);
      try {
        const response = await fetchImpl(url);
        if (response.ok) return;
        last = `HTTP ${response.status}`;
      } catch (error) {
        last = error?.cause?.code ?? error?.message ?? String(error);
      }
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
    throw new Error(`web fixture: the preview server did not answer within ${timeoutMs} ms (last: ${last})`);
  } finally {
    child?.off?.('exit', onExit);
  }
}
