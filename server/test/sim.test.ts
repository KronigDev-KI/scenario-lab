import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from '../src/build.ts';
import { Store } from '../src/db.ts';
import { intervene } from '../src/god.ts';
import { LlmError, ModelGone } from '../src/llm.ts';
import { type Brain, Sim } from '../src/sim.ts';
import { draft } from './fixture.ts';

const brain = (over: Partial<Brain> = {}): Brain => ({
  decide: async (w, p) => (p.placeId === w.places[0]!.id ? { thought: 'weg hier', action: 'go', place: 'Gang' } : { thought: 'zurück', action: 'go', place: 'Raum' }),
  judge: async () => [], happen: async () => [], direct: async () => [], reflect: async () => {}, narrate: async () => ({ title: 'Kapitel', text: 'Text', tension: 10, turning: '' }), ...over,
});
const until = async (f: () => boolean) => { for (let i = 0; i < 400 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(f(), 'timed out'); };

test('every step can be restored, and a branch goes its own way', async () => {
  const store = await Store.open(null), w = build(draft(), 3), id = await store.createRun('A', w);
  const sim = new Sim(store, id, w, 0, brain()), seen: string[] = [JSON.stringify(w)];
  sim.on('message', (m) => { if (m.type === 'step') seen[m.n] = JSON.stringify(sim.world); });
  sim.start(); await until(() => sim.step >= 50); await sim.pause();
  const norm = (s: string) => JSON.parse(s) as unknown;
  for (const n of [0, 1, 39, 40, 41, 50]) assert.deepEqual(await store.stateAt(id, n), norm(seen[n]!), `step ${n}`);
  const other = (await store.branch(id, 20, 'B'))!;
  const b = new Sim(store, other, (await store.stateAt(other, 20))!, 20, brain());
  const [mara] = b.world.people;
  await intervene(b, { type: 'kill', person: mara!.id, cause: 'Test' });
  assert.equal((await store.stateAt(other, 21))!.people[0]!.alive, false);
  assert.equal((await store.stateAt(id, 21))!.people[0]!.alive, true);
  assert.ok((await store.events(other, { step: 20 })).every((e) => e.step <= 20));
  assert.equal((await store.run(other))!.parentId, id);
});

test('an outage pauses nothing for good and changes nothing', async () => {
  const store = await Store.open(null), w = build(draft(), 3), id = await store.createRun('A', w);
  let calls = 0;
  const sim = new Sim(store, id, w, 0, brain({ decide: async () => { calls++; throw new LlmError('model_status', true, true, { status: 503 }); } }));
  sim.start(); await until(() => calls > 0 && !!sim.status.error);
  assert.equal(sim.step, 0); assert.equal(sim.world.t, 0); assert.equal(sim.status.running, true);
  await sim.pause(); assert.equal(sim.status.running, false);
});

test('one bad answer costs only that person a moment', async () => {
  const store = await Store.open(null), w = build(draft(), 3), id = await store.createRun('A', w);
  const sim = new Sim(store, id, w, 0, brain({ decide: async () => { throw new LlmError('kaputt', false); } }));
  sim.start(); await until(() => sim.step >= 3); await sim.pause();
  assert.equal(sim.status.error, null);
});

test('stops at the chosen time', async () => {
  const store = await Store.open(null), w = build(draft(), 3), id = await store.createRun('A', w);
  const sim = new Sim(store, id, w, 0, brain());
  sim.start(60); await until(() => !sim.status.running);
  assert.ok(sim.world.t >= 60 && sim.world.t < 120);
});

test('a model somebody stopped is not woken again', async () => {
  const store = await Store.open(null), w = build(draft(), 3), id = await store.createRun('A', w), normal = brain();
  let calls = 0;
  const sim = new Sim(store, id, w, 0, brain({ decide: async (...a) => { if (++calls > 6) throw new ModelGone(); return normal.decide(...a); } }));
  sim.start(); await until(() => !sim.status.running);
  assert.equal(sim.status.error?.code, 'model_gone');
  const before = calls; await new Promise((r) => setTimeout(r, 80)); assert.equal(calls, before);
  await sim.pause(); assert.equal(sim.status.error?.code, 'model_gone');
});

test('no stretch of time is told in two chapters', async () => {
  const store = await Store.open(null), w = build(draft(), 3), id = await store.createRun('A', w);
  const sim = new Sim(store, id, w, 0, brain());
  sim.start(400); await until(() => !sim.status.running); await sim.pause();
  const again = await store.stateAt(id, sim.step); again!.lastChapterAt = 0;
  const later = new Sim(store, id, again!, sim.step, brain());
  later.start(again!.t + 400); await until(() => !later.status.running); await later.pause();
  const c = await store.chapters(id); assert.ok(c.length >= 2);
  for (let i = 1; i < c.length; i++) assert.ok(c[i]!.t0 >= c[i - 1]!.t1, `${c[i]!.t0} < ${c[i - 1]!.t1}`);
});
