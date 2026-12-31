/** Worlds go on by themselves after the server went down, unless somebody wanted them to stand still. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { after, test } from 'node:test';
import { build } from '../src/build.ts';
import { Store } from '../src/db.ts';
import type { ErrorInfo } from '../src/errors.ts';
import { draft } from './fixture.ts';
import { lab } from './lab.ts';
import { fakeModel } from './model.ts';

const password = 'test-only-resume';
const answer: Parameters<typeof fakeModel>[0] = { slots: 14, delay: 15, answer: (a) => (a.response_format.json_schema.schema.properties?.title ? { title: 'Kapitel', text: 'Text', tension: 10, turning: '' } : { thought: 'Weiter.', action: 'wait', minutes: 20, plan: 'Warten', mood: 'wach' }) };
const shared = await fakeModel(answer), own = await fakeModel(answer), late = await fakeModel(answer), pod = await fakeModel(answer);
const { dir, boot, clean } = lab(shared.url);
after(async () => { await clean(); shared.close(); own.close(); late.close(); pod.close(); });
type Detail = { step: number; status: { running: boolean; stopAt: number | null; error: ErrorInfo | null; retrying?: boolean }; run: { resume: boolean } };
const until = async (f: () => Promise<boolean>, what: string) => { for (const end = Date.now() + 25_000; Date.now() < end;) { if (await f()) return; await new Promise((r) => setTimeout(r, 50)); } assert.fail(`timed out: ${what}`); };

test('what lived goes on, what stood still stays so, and a model somebody stopped is not woken', async () => {
  const store = await Store.open(path.join(dir, 'pg')), rules = { ...draft().rules, needs: false }, world = async () => store.createRun('A', build({ ...draft(), rules }, 3));
  const [runs, paused, goal, off, gone, waits, sleeps] = [await world(), await world(), await world(), await world(), await world(), await world(), await world()] as [number, number, number, number, number, number, number];
  await store.setModelUrl(gone, own.url); await store.setModelUrl(waits, late.url); await store.setModelUrl(sleeps, pod.url); await store.pg.close();

  const a = await boot(); await a.call('POST', 'password', { password });
  const at = (s: typeof a, id: number) => s.call<Detail>('GET', `runs/${id}`);
  await a.call('PATCH', `runs/${off}`, { resume: false });
  for (const id of [runs, paused, off, gone, waits, sleeps]) await a.call('POST', `runs/${id}/play`, {});
  await a.call('POST', `runs/${goal}/play`, { hours: 24 * 60 });
  await until(async () => (await Promise.all([runs, paused, goal, off, gone, waits, sleeps].map((id) => at(a, id)))).every((d) => d.step >= 2), 'all of them live');
  await a.call('POST', `runs/${paused}/pause`, {}); own.close();
  await until(async () => (await at(a, gone)).status.error?.code === 'model_gone', 'the stopped model is noticed');
  const { stopAt } = (await at(a, goal)).status, before = await Promise.all([paused, gone].map((id) => at(a, id))); assert.ok(stopAt);
  await a.kill(); late.close(); pod.state.asleep = true; // Somebody stops this one while the lab is down.

  const b = await boot(); await b.call('POST', 'session', { password });
  const was = await Promise.all([runs, goal].map((id) => at(b, id)));
  await until(async () => (await at(b, runs)).step > was[0]!.step + 1 && (await at(b, goal)).step > was[1]!.step + 1, 'they go on');
  assert.equal((await at(b, goal)).status.stopAt, stopAt, 'with the same goal');
  await until(async () => (await at(b, waits)).status.retrying === true, 'it waits for its model'); assert.equal((await at(b, waits)).status.running, true);
  for (const [i, id] of [paused, gone].entries()) { const d = await at(b, id); assert.equal(d.status.running, false); assert.equal(d.step, before[i]!.step); }
  await until(async () => (await at(b, sleeps)).status.error?.code === 'model_asleep', 'it sees that its model is off'); assert.equal(pod.state.woken, 0, 'and leaves it alone');
  const slept = await at(b, sleeps); assert.equal(slept.status.running, true); pod.state.asleep = false;
  await until(async () => (await at(b, sleeps)).step > slept.step, 'and goes on once it runs again'); assert.equal(pod.state.woken, 0);
  const still = await at(b, off); assert.deepEqual([still.status.running, still.run.resume], [false, false]);
  await b.kill();
  // Switched on again later, a world that stood still at the last start does not come to life by itself.
  const later = await Store.open(path.join(dir, 'pg')); await later.setResume(off, true);
  assert.deepEqual((await later.interrupted()).map((r) => r.id), [runs, goal, waits, sleeps]); await later.pg.close();
});

test('worlds from before 0.3 that were just running go on after the update', async () => {
  const store = await Store.open(null), world = () => store.createRun('A', build(draft(), 3)), [fresh, old] = [await world(), await world()];
  await store.pg.exec(`update runs set step = 5; update runs set updated_at = now() - interval '2 hours' where id = ${old}; alter table runs drop column running`);
  const again = await Store.prepare(store.pg); assert.deepEqual((await again.interrupted()).map((r) => r.id), [fresh]);
  await again.setRunning(fresh, false, null); assert.deepEqual(await (await Store.prepare(store.pg)).interrupted(), [], 'only this once');
});
