/** Time that is passed over, and children who are born meanwhile. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build, type DraftInput, DraftSchema } from '../src/build.ts';
import { Store } from '../src/db.ts';
import { deliver, YEAR } from '../src/family.ts';
import { parts, pass } from '../src/jump.ts';
import { type Brain, Sim } from '../src/sim.ts';
import { advance, DAY, type Person, type World } from '../src/world.ts';
import { scaleOf } from '../../web/src/run/scale.ts';
import { draft, moment, verdict } from './fixture.ts';

const family = (over: Partial<DraftInput> = {}): World => build(DraftSchema.parse({ ...draft(), rules: { ...draft().rules, needs: false }, people: [{ name: 'Anna', age: 34, gender: 'woman', partner: { name: 'Tom', as: 'married' } }, { name: 'Tom', age: 36, gender: 'man' }, { name: 'Lena', age: 6, gender: 'woman', parents: ['Tom', 'Anna'] }].map((p) => ({ role: 'x', character: 'x', goal: 'x', secret: '', voice: 'x', place: 'Raum', ...p })), ...over }), 3);
const by = (w: World, n: string): Person => w.people.find((p) => p.name === n)!;
const brain = (over: Partial<Brain> = {}): Brain => ({ decide: async () => { await moment(); return { thought: '', action: 'wait' }; }, judge: async () => verdict(), happen: async () => [], direct: async () => [], reflect: async () => {}, narrate: async () => ({ title: 'K', text: 'T', tension: 1, turning: '' }), ...over });
const until = async (f: () => boolean) => { for (let i = 0; i < 1000 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(f(), 'timed out'); };
const sim = async (w: World, b: Partial<Brain> = {}) => { const store = await Store.open(null); return new Sim(store, await store.createRun('A', w), w, 0, brain(b)); };
const code = (c: string) => (e: unknown) => (e as { info?: { code: string } }).info?.code === c;

test('time is passed over only when somebody asks, for as long as they say', async () => {
  const told: number[] = [], s = await sim(family(), { drift: async (w, from) => { told.push(w.t - from); return []; }, grow: async (_, p) => { p.role = `Kind ${p.age}`; } }), from = s.world.t;
  await s.jump(2 * YEAR); assert.throws(() => s.start(), code('jump_running')); await until(() => !s.status.jump); assert.equal(s.status.error, null); assert.equal(s.world.t, from + 2 * YEAR); assert.equal(told.length, parts(2 * YEAR)); assert.equal(told.reduce((a, b) => a + b, 0), 2 * YEAR);
  const lena = by(s.world, 'Lena'); assert.equal(lena.age, 8); assert.equal(lena.role, 'Kind 8'); assert.ok(!s.status.running, 'a world that stood still stands still'); assert.ok(s.world.people.every((p) => p.needs.hunger < 50 && !p.sleeping));
  by(s.world, 'Tom').bound = true; await assert.rejects(s.jump(DAY), code('jump_stuck')); delete by(s.world, 'Tom').bound;
  void s.start(); await until(() => s.step > 20); await s.jump(30 * DAY); await until(() => !s.status.jump); assert.ok(s.status.running, 'a world that lived goes on'); await s.pause();
  assert.ok(parts(60 * YEAR) <= 12 && parts(DAY) === 1);
  // The day the world ends is the end of every jump as well.
  const e = await sim(family({ rules: { ...draft().rules, needs: false, endDay: 3 } })); await e.jump(YEAR); await until(() => !e.status.jump); assert.ok(e.world.t <= 3 * DAY); await assert.rejects(e.jump(DAY), code('jump_end'));
});

test('a jump stops where it gets serious, and a pause breaks it off', async () => {
  const hungry = await sim(family({ rules: { ...draft().rules, needs: true } })); await hungry.jump(YEAR); await until(() => !hungry.status.jump); assert.ok(hungry.world.t < 10 * DAY, 'there is nothing left to eat');
  let n = 0; const s = await sim(family(), { drift: async (_w, _f, _e, signal) => { n++; await new Promise((ok, no) => { const t = setTimeout(ok, 60); signal?.addEventListener('abort', () => { clearTimeout(t); no(new Error('aborted')); }); }); return []; } });
  await s.jump(5 * YEAR); await until(() => n >= 2); await s.pause(); assert.equal(s.status.jump ?? null, null); assert.ok(s.world.t < 5 * YEAR && s.world.t > 0, 'what was told stays'); assert.ok(!s.status.error);
});

test('children are born while time is passed over, and while it is not', async () => {
  const w = family(), anna = by(w, 'Anna'), tom = by(w, 'Tom'); w.rules.death = false; anna.pregnant = { by: tom.id, since: -200 * DAY, due: 60, known: true };
  const s = await sim(w, { christen: async () => 'Mia' }); void s.start(); await until(() => s.world.people.length === 4); await s.pause(); const mia = by(s.world, 'Mia'); assert.ok(mia.born! >= 60 && mia.born! < 120, 'at the minute it is due'); assert.ok(s.world.t < DAY);
  by(s.world, 'Anna').pregnant = { by: tom.id, since: s.world.t, due: s.world.t + 200 * DAY, known: true }; s.world.rules.death = false; await s.change(async () => ({ events: [] })); await s.jump(YEAR); await until(() => !s.status.jump); assert.ok(s.world.people.length >= 5); assert.ok(s.world.people.every((p) => p.age >= 0 && p.name));
  advance(s.world, s.world.t + 60);
});

test('in a jump somebody helps at a birth, if there is anybody', () => {
  const dies = (cared: boolean, alone = false) => Array.from({ length: 600 }, (_, seed) => {
    const w = family({}), anna = by(w, 'Anna'); w.rules.illness = false; w.seed = seed * 7919 + 1; if (alone) w.people = [anna]; anna.pregnant = { by: '', since: -270 * DAY, due: 0, known: true }; deliver(w, anna, 'Max', 'man', cared);
    for (let d = 0; d < 3; d++) pass(w, w.t + DAY); return w.people.some((p) => !p.alive);
  }).filter(Boolean).length;
  assert.equal(dies(true), 0); assert.ok(dies(false) > 0, 'while the world lives it is up to them'); assert.ok(dies(true, true) > dies(false), 'and whoever is alone stays alone');
});

test('on the timeline years take little room, and every moment is found again', () => {
  const plain = scaleOf([0, 30, 400], 400); assert.deepEqual([plain.width, plain.to(123), plain.from(123), plain.leaps.length], [400, 123, 123, 0]);
  const index = [0, 300, 600, 600 + YEAR, 600 + 3 * YEAR, 600 + 3 * YEAR + 500], end = index.at(-1)!, s = scaleOf(index, end); assert.equal(s.leaps.length, 1, 'the parts of one leap are one'); assert.ok(s.width < 2000 && s.to(600) / s.width > 0.3);
  for (const t of [0, 250, 600, 600 + YEAR, 600 + 2.5 * YEAR, 600 + 3 * YEAR, end]) assert.ok(Math.abs(s.from(s.to(t)) - t) < 1, `${t}`); let last = -1; for (let t = 0; t <= end; t += end / 300) { assert.ok(s.to(t) > last); last = s.to(t); }
});
