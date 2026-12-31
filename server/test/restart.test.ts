/** The real server, killed in the middle of a run: what anybody thought and remembers has to be there afterwards. */
import assert from 'node:assert/strict';
import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { build } from '../src/build.ts';
import { Store } from '../src/db.ts';
import type { World } from '../src/world.ts';
import { draft } from './fixture.ts';
import { fakeModel } from './model.ts';

const dir = mkdtempSync(path.join(os.tmpdir(), 'lab-restart-')), password = 'test-only-restart';
let n = 0, server: ChildProcess | null = null;
const model = await fakeModel({ slots: 14, delay: 5, answer: (a) => (a.response_format.json_schema.schema.properties?.title ? { title: 'Kapitel', text: 'Text', tension: 10, turning: '' } : { thought: `Gedanke ${++n}`, action: 'wait', plan: `Plan ${n}`, mood: 'wach' }) });
after(async () => { if (server && server.exitCode === null && !server.signalCode) { server.kill('SIGKILL'); await once(server, 'exit'); } model.close(); rmSync(dir, { recursive: true, maxRetries: 10, retryDelay: 200 }); });

const freePort = async () => { const s = createServer(); await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok)); const { port } = s.address() as AddressInfo; await new Promise((ok) => s.close(ok)); return port; };
async function boot() {
  const port = await freePort();
  const child = server = spawn(process.execPath, ['server/src/main.ts'], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: dir, LLM_URL: model.url }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise<void>((ok, bad) => { child.stdout!.on('data', (d) => String(d).includes('running') && ok()); child.on('exit', () => bad(new Error('the server did not start'))); });
  let cookie = '';
  const call = async <T>(method: string, where: string, body?: unknown) => {
    const r = await fetch(`http://127.0.0.1:${port}/api/${where}`, { method, headers: { cookie, ...(body !== undefined && { 'content-type': 'application/json' }) }, ...(body !== undefined && { body: JSON.stringify(body) }) });
    cookie = r.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    assert.equal(r.status, 200, `${method} ${where}`);
    return await r.json() as T;
  };
  return { call, kill: async () => { child.kill('SIGKILL'); await once(child, 'exit'); } };
}
type Detail = { step: number; state: World; run: { modelUrl: string | null } };
type Event = { step: number; kind: string; text: string };

test('thoughts, memories and plans outlive a server that is killed', async () => {
  // The database of version 0.1 did not know models of single worlds.
  const store = await Store.open(path.join(dir, 'pg')), id = await store.createRun('A', build(draft(), 3));
  const planned = await store.saveDraft('x', { ...draft(), modelUrl: `${model.url}/e/own` });
  await store.pg.exec('alter table runs drop column model_url'); await store.pg.close();

  const a = await boot();
  await a.call('POST', 'password', { password });
  await a.call('PUT', `runs/${id}/model`, { url: `${model.url}/e/own` });
  assert.ok(!JSON.stringify(await a.call('GET', 'runs')).includes('/e/own'), 'the address is in no list');
  const started = (await a.call<{ id: number }>('POST', `drafts/${planned}/start`, {})).id; await a.call('POST', `runs/${started}/pause`, {});
  assert.equal((await a.call<Detail>('GET', `runs/${started}`)).run.modelUrl, `${model.url}/e/own`);
  await assert.rejects(a.call('PUT', `runs/${id}/model`, { url: 'file:///etc/passwd' }), /400 !== 200|runs/);
  await a.call('POST', `runs/${id}/god`, { type: 'memory', person: (await a.call<Detail>('GET', `runs/${id}`)).state.people[0]!.id, text: 'Der Schlüssel liegt unterm Tisch' });
  await a.call('POST', `runs/${id}/play`, {});
  let before: Detail; do { await new Promise((r) => setTimeout(r, 100)); before = await a.call<Detail>('GET', `runs/${id}`); } while (before.step < 45);
  const events = await a.call<Event[]>('GET', `runs/${id}/events?step=${before.step}&limit=1000`);
  await a.kill();

  const b = await boot(); await b.call('POST', 'session', { password });
  const now = await b.call<Detail>('GET', `runs/${id}`);
  assert.ok(now.step >= before.step);
  assert.deepEqual(await b.call('GET', `runs/${id}/state?step=${before.step}`), before.state);
  assert.deepEqual(await b.call('GET', `runs/${id}/events?step=${before.step}&limit=1000`), events);
  assert.ok(events.some((e) => e.kind === 'thought' && /Gedanke \d/.test(e.text)));
  assert.ok(now.state.people[0]!.memories.some((m) => m.text === 'Der Schlüssel liegt unterm Tisch'));
  assert.match(now.state.people[1]!.plan, /Plan \d/);
  assert.equal(now.run.modelUrl, `${model.url}/e/own`);

  // And they think on with all of it.
  const from = model.asked.length;
  await b.call('POST', `runs/${id}/play`, {});
  for (let i = 0; i < 100 && (await b.call<Detail>('GET', `runs/${id}`)).step < now.step + 3; i++) await new Promise((r) => setTimeout(r, 50));
  assert.ok(model.asked.slice(from).some((q) => q.messages.some((m) => m.content.includes('Der Schlüssel liegt unterm Tisch'))));
  assert.ok((await b.call<Detail>('GET', `runs/${id}`)).step >= now.step + 3);
  await b.kill();
});
