import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from '../src/build.ts';
import { Store } from '../src/db.ts';
import { apply } from '../src/delta.ts';
import { exportName, exportWorld } from '../src/export.ts';
import { intervene } from '../src/god.ts';
import { type Brain, Sim } from '../src/sim.ts';
import type { World } from '../src/world.ts';
import { draft, moment, verdict } from './fixture.ts';

const SECRET = 'http://127.0.0.1:9/e/very-secret';
const brain: Brain = {
  decide: async (w, p) => { await moment(); return p.placeId === w.places[0]!.id ? { thought: `weg hier ${w.t}`, action: 'go', place: 'Gang' } : { thought: 'zurück', action: 'go', place: 'Raum' }; },
  judge: async () => verdict(), happen: async () => [], direct: async () => [], reflect: async () => {}, narrate: async () => ({ title: 'Kapitel', text: 'Text', tension: 10, turning: 'Tür' }),
};
type Export = { format: string; version: number; world: { title: string; steps: number; branchOf: unknown }; chapters: { title: string; from: { clock: string } }[]; start: World; end: World; steps: { n: number; day: number; clock: string; events: { kind: string; actor: string | null; place: string | null; text: string }[]; people: { name: string; place: string; hunger: number }[]; change: never }[]; memories: { name: string; all: { text: string; clock: string }[] }[] };

test('an exported world holds everything, also while it goes on living', async () => {
  const store = await Store.open(null), d = draft(), w = build({ ...d, rules: { ...d.rules, needs: false } }, 3), id = await store.createRun('A: "B"?', w, SECRET), sim = new Sim(store, id, w, 0, brain);
  const [mara] = w.people;
  await intervene(sim, { type: 'memory', person: mara!.id, text: 'Der Schlüssel liegt unterm Tisch' });
  await intervene(sim, { type: 'forget', person: mara!.id, t: 0, text: 'Der Schlüssel liegt unterm Tisch' });
  const until = async (n: number) => { while (sim.step < n && sim.status.running) await new Promise((r) => setTimeout(r, 5)); };
  sim.start(); await until(130);
  let file = ''; for await (const part of exportWorld(store, id)) { file += part; await until(sim.step + 1); }
  await sim.pause();
  const x = JSON.parse(file) as Export;
  assert.deepEqual([x.format, x.version, x.world.title, x.world.branchOf], ['scenario-lab-world', 1, 'A: "B"?', null]);
  assert.ok(x.world.steps >= 130 && x.world.steps < sim.step);
  assert.deepEqual(x.steps.map((s) => s.n), Array.from({ length: x.world.steps }, (_, i) => i + 1));
  // The changes lead from the start to the end, without any gap.
  assert.deepEqual(x.steps.reduce<unknown>((s, { change }) => apply(s, change), x.start), x.end);
  assert.deepEqual(x.end, await store.stateAt(id, x.world.steps));
  const events = x.steps.flatMap((s) => s.events), stored = await store.stepEvents(id, 1, x.world.steps);
  assert.deepEqual(events.map((e) => e.text), stored.map((e) => e.text));
  const thought = events.find((e) => e.kind === 'thought')!;
  assert.match(thought.text, /weg hier/); assert.ok(['Mara', 'Tom', 'Lea'].includes(thought.actor!)); assert.ok(thought.place);
  assert.deepEqual(x.steps[5]!.people.map((p) => p.name), ['Mara', 'Tom', 'Lea']);
  assert.ok(x.chapters.length); assert.equal(x.chapters[0]!.from.clock, '08:00');
  // What somebody has forgotten since is still in the file.
  assert.ok(!x.end.people[0]!.memories.some((m) => m.text.includes('Schlüssel')));
  assert.ok(x.memories[0]!.all.some((m) => m.text.includes('Schlüssel') && m.clock === '08:00'));
  for (const [i, p] of x.end.people.entries()) for (const m of p.memories) assert.ok(x.memories[i]!.all.some((a) => a.text === m.text));
  assert.ok(!file.includes('very-secret'), 'the address of the model stays here');

  const branch = (await store.branch(id, 20, 'C'))!; assert.equal(await store.modelUrl(branch), SECRET);
  file = ''; for await (const part of exportWorld(store, branch)) file += part;
  assert.deepEqual((JSON.parse(file) as Export).world.branchOf, { title: 'A: "B"?', step: 20 });
});

test('the file name works everywhere', () => {
  assert.equal(exportName('Villa: "Tag 1"/2?'), 'Villa Tag 1 2.json'); assert.equal(exportName('Käse …'), 'Käse ….json'); assert.equal(exportName('???'), 'world.json'); assert.equal(exportName('Ende...'), 'Ende.json');
});
