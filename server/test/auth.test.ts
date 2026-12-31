import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.ts';
import { build } from '../src/build.ts';
import { Store } from '../src/db.ts';
import { draft } from './fixture.ts';

const dir = mkdtempSync(path.join(os.tmpdir(), 'lab-')), good = 'test-only-first', next = 'test-only-second';
let store: Store, app: ReturnType<typeof createApp>, base = '', run = 0;
before(async () => { store = await Store.open(null); run = await store.createRun('T', build(draft(), 1)); app = createApp(store, dir); await new Promise<void>((ok) => app.server.listen(0, '127.0.0.1', ok)); base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}/api/`; });
after(async () => { app.server.closeAllConnections(); app.server.close(); await store.pg.close(); rmSync(dir, { recursive: true }); });

const call = async (method: string, where: string, o: { cookie?: string; body?: unknown; headers?: Record<string, string> } = {}) => {
  const r = await fetch(base + where, { method, headers: { ...(o.cookie && { cookie: o.cookie }), ...(o.body !== undefined && { 'content-type': 'application/json' }), ...o.headers }, ...(o.body !== undefined && { body: JSON.stringify(o.body) }) });
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], raw: r.headers.get('set-cookie'), json: await r.json() as { state?: string; here?: boolean; error?: { code: string; params?: { seconds: number } } } };
};

test('login from the first password to the last', async () => {
  // Nothing opens before there is a password, and only this computer may choose it.
  for (const [m, p] of [['GET', 'status'], ['GET', 'runs'], ['GET', `runs/${run}`], ['GET', `runs/${run}/stream`], ['GET', `runs/${run}/export`], ['PUT', `runs/${run}/model`], ['POST', 'drafts'], ['DELETE', `runs/${run}`], ['PUT', 'password'], ['GET', 'nothing']] as const) assert.equal((await call(m, p, m === 'GET' ? {} : { body: {} })).status, 401, `${m} ${p}`);
  assert.deepEqual((await call('GET', 'session')).json, { state: 'setup', here: true });
  assert.equal((await call('POST', 'password', { body: { password: good }, headers: { 'x-forwarded-for': '10.0.0.9' } })).json.error?.code, 'setup_elsewhere');
  assert.equal((await call('POST', 'password', { body: { password: 'short' } })).json.error?.code, 'short_password');
  const first = await call('POST', 'password', { body: { password: good } });
  assert.equal(first.status, 200); assert.match(first.raw!, /HttpOnly; SameSite=Strict/);
  assert.equal((await call('POST', 'password', { body: { password: next } })).status, 401, 'the password cannot be set twice');
  const file = readFileSync(path.join(dir, 'auth.json'), 'utf8');
  assert.ok(!file.includes(good) && !file.includes(first.cookie!.split('=')[1]!), 'neither password nor key is stored');
  assert.equal((await call('GET', 'runs', { cookie: first.cookie })).status, 200);
  assert.equal((await call('GET', 'runs', { cookie: 'scenario_lab=wrong' })).status, 401);
  assert.equal((await call('GET', 'session')).json.state, 'out');

  // Logging out ends this session and its open stream, not the others.
  const second = await call('POST', 'session', { body: { password: good } });
  const stream = await fetch(`${base}runs/${run}/stream`, { headers: { cookie: second.cookie! } }), text = stream.text();
  assert.equal(stream.status, 200);
  assert.equal((await call('DELETE', 'session', { cookie: second.cookie })).status, 200);
  assert.match(await text, /hello/);
  assert.equal((await call('GET', 'runs', { cookie: second.cookie })).status, 401);
  assert.equal((await call('GET', 'runs', { cookie: first.cookie })).status, 200);

  // A new password needs the old one and ends every other session.
  const third = await call('POST', 'session', { body: { password: good } });
  assert.equal((await call('PUT', 'password', { cookie: third.cookie, body: { current: 'no', next } })).json.error?.code, 'wrong_password');
  const changed = await call('PUT', 'password', { cookie: third.cookie, body: { current: good, next } });
  assert.equal(changed.status, 200);
  assert.equal((await call('GET', 'runs', { cookie: first.cookie })).status, 401);
  assert.equal((await call('GET', 'runs', { cookie: changed.cookie })).status, 200);
  assert.equal((await call('POST', 'session', { body: { password: good } })).json.error?.code, 'wrong_password');

  // Guessing gets slow, even with the right password at the end.
  for (let i = 0; i < 4; i++) await call('POST', 'session', { body: { password: `guess ${i}` } });
  const blocked = await call('POST', 'session', { body: { password: next } });
  assert.equal(blocked.json.error?.code, 'too_many'); assert.ok(blocked.json.error!.params!.seconds >= 1);
  await new Promise((r) => setTimeout(r, 2100));
  assert.equal((await call('POST', 'session', { body: { password: next } })).status, 200);
});
