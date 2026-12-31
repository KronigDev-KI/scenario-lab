/** A small server that answers like llama-server and notes what it is asked. */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

type Asked = { id_slot?: number; messages: { content: string }[]; response_format: { json_schema: { schema: { properties?: Record<string, unknown> } } } };
export async function fakeModel(o: { slots?: number; answer?: (a: Asked) => unknown; delay?: number; /** Takes every question and never answers, like a pod that is still starting. */ hang?: boolean; /** Like a pod in Podkiln that is stopped: every question but a preflight wakes it. */ asleep?: boolean } = {}) {
  const asked: Asked[] = [], state = { slots: o.slots ?? 0, busy: 0, most: 0, asleep: !!o.asleep, woken: 0 };
  const server = createServer((req, res) => {
    let body = ''; req.on('data', (c) => { body += c; }); req.on('end', async () => {
      if (o.hang) return;
      if (req.method === 'OPTIONS') { res.writeHead(state.asleep ? 204 : 200, { 'access-control-allow-methods': state.asleep ? '*' : 'GET, POST' }); res.end(); return; }
      if (state.asleep) { state.asleep = false; state.woken++; }
      res.setHeader('content-type', 'application/json');
      if (req.method === 'GET') { res.end(JSON.stringify(req.url?.endsWith('/slots') ? Array.from({ length: state.slots }, () => ({})) : { data: [{ id: 'fake.gguf' }] })); return; }
      const a = JSON.parse(body) as Asked; asked.push(a);
      state.most = Math.max(state.most, ++state.busy);
      if (o.delay) await new Promise((r) => setTimeout(r, o.delay));
      state.busy--;
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(o.answer?.(a) ?? { ok: true }) }, finish_reason: 'stop' }], usage: { completion_tokens: 5, prompt_tokens: 5 } }));
    });
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, asked, state, close: () => { server.closeAllConnections(); server.close(); } };
}
