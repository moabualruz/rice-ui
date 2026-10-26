// serve-live-stub.ts: the stub API server as a standalone process for device and webview proofs of the SSE
// subscriber (ticket rice-ui-v1/05). Not part of the published package. Run with Node 24 (types are stripped):
//   node packages/core/test/serve-live-stub.ts
// Environment: HOST (default 0.0.0.0), PORT (default 8787), TICK_MS (default 500), DROP_EVERY_MS (restart the
// server, dropping every connection, this often; default 0 = never), REQUIRE_TOKEN (default 1: the watch route
// needs "Authorization: Bearer good-token"). Every request is logged as one line: method, path, Origin,
// whether a bearer token and a Last-Event-ID came with it, and the body of POST /api/v1/probes/echo (probe reports).
import { StubServer, VALID_TOKEN } from './stub-server.ts';

class LoggingStub extends StubServer {
  protected override async handle(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse): Promise<void> {
    const bearer = req.headers.authorization === `Bearer ${VALID_TOKEN}` ? 'yes' : req.headers.authorization ? 'wrong' : 'no';
    console.log(
      `${new Date().toISOString()} ${req.method} ${req.url} origin=${req.headers.origin ?? '-'} bearer=${bearer} last-event-id=${req.headers['last-event-id'] ?? '-'} acrh=${req.headers['access-control-request-headers'] ?? '-'} ua=${String(req.headers['user-agent'] ?? '-').slice(0, 70)}`,
    );
    await super.handle(req, res);
    const r = this.requests.at(-1);
    if (r && r.method === 'POST' && r.path === '/api/v1/probes/echo') console.log(`  probe report: ${r.body.slice(0, 4000)}`);
  }
}

const host = process.env.HOST ?? '0.0.0.0';
const port = Number(process.env.PORT ?? 8787);
const tickMs = Number(process.env.TICK_MS ?? 500);
const dropEvery = Number(process.env.DROP_EVERY_MS ?? 0);

const stub = new LoggingStub();
stub.sseRequireToken = process.env.REQUIRE_TOKEN !== '0';
stub.sseHeartbeatMs = 5000;
await stub.start(port, host);
console.log(`live stub on ${host}:${port}; tick ${tickMs} ms; drop every ${dropEvery || 'never'} ms; token ${stub.sseRequireToken ? 'required' : 'not required'}`);

let seq = 0;
setInterval(() => stub.publish('tick', JSON.stringify({ seq: ++seq, at: new Date().toISOString() })), tickMs);
if (dropEvery > 0) {
  setInterval(() => {
    console.log(`${new Date().toISOString()} DROP: restarting the server, every connection ends (log kept at seq ${seq})`);
    void stub.restart();
  }, dropEvery);
}
