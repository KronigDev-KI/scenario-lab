import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from '../src/build.ts';
import { Store } from '../src/db.ts';
import { intervene } from '../src/god.ts';
import { LlmError, ModelGone } from '../src/llm.ts';
import { type Brain, Sim } from '../src/sim.ts';
import { draft, moment, verdict } from './fixture.ts';

const brain = (over: Partial<Brain> = {}): Brain => ({
  decide: async (w, p) => { await moment(); return p.placeId === w.places[0]!.id ? { thought: 'weg hier', action: 'go', place: 'Gang' } : { thought: 'zurück', action: 'go', place: 'Raum' }; },
  judge: async () => verdict(), happen: async () => [], direct: async () => [], reflect: async () => {}, narrate: async () => ({ title: 'Kapitel', text: 'Text', tension: 10, turning: '' }), ...over,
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
  const sim = new Sim(store, id, w, 0, brain({ decide: async () => { await moment(); throw new LlmError('kaputt', false); } }));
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

test('a world that stands still can be changed too', async () => {
  const store = await Store.open(null), w = build(draft(), 3), id = await store.createRun('A', w);
  const sim = new Sim(store, id, w, 0, brain());
  sim.start(); await until(() => sim.step >= 3); await sim.pause();
  assert.equal(await sim.change(async (_, signal) => ({ events: [], result: signal.aborted })), false);
});

test('closing does not wait for a chapter, and the next start writes it', async () => {
  const store = await Store.open(null), w = build(draft(), 3), id = await store.createRun('A', w);
  const hangs: Brain['narrate'] = (_w, _e, _b, signal) => new Promise((_, bad) => signal!.addEventListener('abort', () => bad(signal!.reason), { once: true }));
  const sim = new Sim(store, id, w, 0, brain({ narrate: hangs }));
  sim.start(400); await until(() => !sim.status.running); await sim.close();
  assert.equal((await store.chapters(id)).length, 0);
  const next = new Sim(store, id, (await store.stateAt(id, sim.step))!, sim.step, brain());
  next.start(sim.world.t + 60); await until(() => !next.status.running); await next.pause();
  assert.equal((await store.chapters(id))[0]!.t0, 0);
});

test('a running world changes its model without standing still', async () => {
  const store = await Store.open(null), w = build(draft(), 3), id = await store.createRun('A', w), normal = brain();
  let broken = true;
  const sim = new Sim(store, id, w, 0, brain({ decide: async (...a) => { if (broken) throw new LlmError('model_unreachable', true, true); return normal.decide(...a); } }));
  sim.start(); await until(() => !!sim.status.error);
  broken = false; await sim.useModel('http://other'); // Without this it would wait for its next try.
  await until(() => sim.step >= 3); assert.equal(sim.status.error, null); assert.equal(sim.modelUrl, 'http://other');
  await sim.pause(); const { step } = sim; await sim.useModel(null); await new Promise((r) => setTimeout(r, 50));
  assert.equal(sim.step, step, 'a paused one stays paused');
});
