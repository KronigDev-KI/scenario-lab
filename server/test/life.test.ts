/** What life brings by itself: illness, losses, children who lose their parents. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { legalMoves, menu, moveId, perform } from '../src/actions.ts';
import { afflict, ailing, AILS, ailsOf, cure, has, looksIll } from '../src/ails.ts';
import { soothe } from '../src/body.ts';
import { build, type DraftInput, DraftSchema } from '../src/build.ts';
import { Store } from '../src/db.ts';
import { adopt, barren, carrying, conceive, deliver, guardians, mayEnd, stillborn, YEAR } from '../src/family.ts';
import { Intervention, intervene } from '../src/god.ts';
import { texts } from '../src/i18n/index.ts';
import { pass } from '../src/jump.ts';
import { settled } from '../src/life.ts';
import { type Brain, Sim } from '../src/sim.ts';
import { advance, DAY, hurt, type Person, type World, type WorldEvent } from '../src/world.ts';
import { draft, moment, verdict } from './fixture.ts';

type Someone = Partial<DraftInput['people'][number]> & { name: string };
const world = (people: Someone[], seed = 3, over: Partial<DraftInput> = {}): World => build(DraftSchema.parse({ ...draft(), places: [...draft().places, { name: 'Garten', description: 'Wiese', indoor: false, ground: 'grass', size: 2, props: [], exits: ['Gang'], facts: [] }], rules: { ...draft().rules, needs: false }, people: people.map((p) => ({ age: 30, role: 'x', character: 'x', goal: 'x', secret: '', voice: 'x', place: 'Raum', ...p })), ...over }), seed);
const pair = (seed = 3): World => world([{ name: 'Anna', gender: 'woman', sterile: false, partner: { name: 'Tom', as: 'married' } }, { name: 'Tom', gender: 'man', sterile: false }], seed);
const by = (w: World, n: string): Person => w.people.find((p) => p.name === n)!;
const can = (w: World, p: Person) => new Set(menu(legalMoves(w, p)).split(', ').map(moveId));
const brain: Brain = { decide: async () => { await moment(); return { thought: '', action: 'wait' }; }, judge: async () => verdict(), happen: async () => [], direct: async () => [], reflect: async () => {}, narrate: async () => ({ title: 'K', text: 'T', tension: 1, turning: '' }) };
const many = (n: number, f: (seed: number) => boolean) => Array.from({ length: n }, (_, i) => f(i * 7919 + 1)).filter(Boolean).length;

test('illness comes by itself, spreads, passes or kills, and can be switched off', () => {
  const ill = (age: number, over: Partial<World['rules']> = {}) => many(150, (seed) => { const w = world([{ name: 'Ada', age }], seed); Object.assign(w.rules, over); for (let d = 0; d < 365 && by(w, 'Ada').alive; d++) advance(w, w.t + DAY); return !by(w, 'Ada').alive; });
  assert.ok(ill(30) <= 3, 'the young rarely die'); assert.ok(ill(88) > ill(30)); assert.equal(ill(88, { death: false }), 0);
  const w = world([{ name: 'Ada' }, { name: 'Ben' }, { name: 'Cem', place: 'Garten' }]), [ada, ben, cem] = w.people as [Person, Person, Person]; afflict(w, ada, 'flu'); assert.ok(has(ada, 'flu') && looksIll(ada));
  let caught = false; for (let d = 0; d < 6; d++) { w.t += DAY; for (const p of w.people) ailing(w, p, w.t - DAY); caught ||= has(ben, 'flu'); } assert.ok(caught && !has(cem, 'flu'), 'only whoever is near catches it');
  for (let d = 0; d < 12; d++) { w.t += DAY; ailing(w, ada, w.t - DAY); } assert.ok(!has(ada, 'flu') && ada.health < 90 && ada.health > 60, `${ada.health}`);
  const off = world([{ name: 'Ada', age: 80 }]); off.rules.illness = false; for (let d = 0; d < 700; d++) { off.t += DAY; ailing(off, by(off, 'Ada'), off.t - DAY); } assert.equal(by(off, 'Ada').ails, undefined);
  // Care helps against the flu and not against cancer.
  const c = world([{ name: 'Ada' }]), a = by(c, 'Ada'); afflict(c, a, 'flu'); afflict(c, a, 'cancer'); const harm = (x: string) => a.ails!.find((y) => y.what === x)!.harm!, was = [harm('flu'), harm('cancer')]; soothe(a, 0.4); assert.ok(harm('flu') < was[0]! && harm('cancer') === was[1]);
  cure(c, a, 'cancer'); assert.deepEqual(ailsOf(a), ['flu']); for (const l of ['de', 'en'] as const) for (const x of AILS) assert.ok(texts(l).ails[x].falls('A').includes('A'));
});

test('a pregnancy can end in many ways', () => {
  const at = (seed: number, days: number) => { const w = pair(seed), anna = by(w, 'Anna'); anna.pregnant = { by: by(w, 'Tom').id, since: 0, due: days * DAY, known: true }; w.t = days * DAY; return { w, anna }; };
  const lost = many(400, (seed) => { const { w, anna } = at(seed, 20); for (let d = 20; d < 84 && anna.pregnant; d++) { w.t += DAY; carrying(w, anna, 24); } return !anna.pregnant; }); assert.ok(lost > 20 && lost < 80, `${lost} of 400 miscarry`);
  const dead = (days: number) => many(400, (seed) => { const { w, anna } = at(seed, days), r = stillborn(w, anna); return !!r && r[0]!.text.includes('totes Kind') && !anna.pregnant && w.people.length === 2; }); assert.ok(dead(268) < 10 && dead(190) > dead(230) && dead(230) > 0);
  const { w, anna } = at(5, 220); const early = deliver(w, anna, 'Max', 'man'); assert.ok(early.some((e) => e.text.includes('zu früh')) && by(w, 'Max').health < 100);
  const t = at(5, 265); t.anna.pregnant!.twins = true; deliver(t.w, t.anna, 'Max', 'man'); assert.ok(t.anna.pregnant); deliver(t.w, t.anna, 'Mia', 'woman'); assert.ok(!t.anna.pregnant); assert.deepEqual(by(t.w, 'Max').parents, by(t.w, 'Mia').parents); assert.equal(by(t.w, 'Max').born, by(t.w, 'Mia').born);
  // She decides it alone, in the first months, and only if she is sure.
  const e = at(5, 60); assert.ok(can(e.w, e.anna).has('end') && !can(e.w, by(e.w, 'Tom')).has('end')); perform(e.w, e.anna, { thought: '', action: 'end', sure: 'no' }); assert.ok(e.anna.pregnant); const r = perform(e.w, e.anna, { thought: '', action: 'end', sure: 'yes' }); assert.ok(!e.anna.pregnant && r.events.some((x) => x.text.includes('bricht')));
  assert.ok(!mayEnd(at(5, 200).w, at(5, 200).anna));
});

test('some cannot have children, and a child may have another father', () => {
  const tries = (w: World, a: Person, b: Person) => { for (let i = 0; i < 300 && !a.pregnant; i++) { w.t += DAY; conceive(w, a, b, false); } return !!a.pregnant; };
  const w = pair(); by(w, 'Tom').sterile = true; assert.ok(barren(by(w, 'Tom'))); assert.ok(!tries(w, by(w, 'Anna'), by(w, 'Tom')));
  const x = world([{ name: 'Anna', gender: 'woman', sterile: false, partner: { name: 'Tom', as: 'married' } }, { name: 'Tom', gender: 'man' }, { name: 'Jan', gender: 'man', sterile: false }]), anna = by(x, 'Anna'); x.rules.death = false; assert.ok(tries(x, anna, by(x, 'Jan')));
  x.t = anna.pregnant!.since + 40 * DAY; carrying(x, anna, 1); assert.ok(anna.memories.some((m) => m.text.includes('Jan, nicht Tom'))); delete anna.pregnant!.twins; x.t = anna.pregnant!.due; deliver(x, anna, 'Max', 'man'); assert.deepEqual(by(x, 'Max').parents, [anna.id, by(x, 'Tom').id]); assert.equal(by(x, 'Max').father, by(x, 'Jan').id);
  // Nobody who forced themselves on her counts as a parent.
  const f = world([{ name: 'Anna', gender: 'woman', sterile: false }, { name: 'Jan', gender: 'man', sterile: false }]), a = by(f, 'Anna'), jan = by(f, 'Jan'); for (let i = 0; i < 300 && !a.pregnant; i++) { f.t += DAY; conceive(f, jan, a, false, true); } assert.ok(a.pregnant!.forced); delete a.pregnant!.twins; f.t = a.pregnant!.due; deliver(f, a, 'Mia', 'woman'); assert.deepEqual([by(f, 'Mia').parents, by(f, 'Mia').father], [[a.id], jan.id]);
  const kid = world([{ name: 'Kim', age: 17, gender: 'woman' }, { name: 'Jan', gender: 'man' }]); for (let i = 0; i < 300; i++) { kid.t += DAY; conceive(kid, by(kid, 'Jan'), by(kid, 'Kim'), false, true); } assert.equal(by(kid, 'Kim').pregnant, undefined);
});

test('a child without anybody is taken in', () => {
  const w = world([{ name: 'Eva', gender: 'woman' }, { name: 'Kim', age: 8, parents: ['Eva'] }, { name: 'Ida', gender: 'woman', partner: { name: 'Uta', as: 'married' } }, { name: 'Uta', gender: 'woman' }]), [eva, kim, ida, uta] = w.people as [Person, Person, Person, Person];
  assert.ok(!can(w, ida).has('adopt')); hurt(w, eva, 1000, 'x'); assert.ok(can(w, ida).has('adopt') && !can(w, kim).has('adopt')); perform(w, ida, { thought: '', action: 'adopt', who: 'Kim' }); assert.deepEqual(guardians(w, kim), [ida, uta]); assert.ok(!can(w, uta).has('adopt')); assert.ok(adopt.length);
});

test('a jump goes through illness and death, buries the dead and leaves no child alone', () => {
  const w = world([{ name: 'Opa', age: 90, gender: 'man' }, { name: 'Eva', age: 60, gender: 'woman' }, { name: 'Kim', age: 2, gender: 'woman' }, { name: 'Ida', age: 20, gender: 'woman' }]); const all = []; w.rules.illness = false; hurt(w, by(w, 'Eva'), 1000, 'x');
  for (let d = 0; d < 365 * 15; d++) { const r = pass(w, w.t + DAY); all.push(...r.events); assert.equal(r.stop, undefined); }
  const opa = by(w, 'Opa'); assert.ok(!opa.alive); assert.equal(opa.body!.lies, 'buried'); assert.equal(w.places.find((o) => o.id === opa.placeId)!.name, 'Garten'); assert.ok(all.some((e) => e.text.includes('Opa wird begraben'))); assert.ok(by(w, 'Kim').raisedBy?.includes(by(w, 'Ida').id)); assert.equal(by(w, 'Kim').age, Math.floor((w.t - by(w, 'Kim').born!) / YEAR));
});

test('the user gives and takes illnesses', async () => {
  const w = world([{ name: 'Ada' }]), store = await Store.open(null), s = new Sim(store, await store.createRun('A', w), w, 0, brain), ada = () => by(s.world, 'Ada'), god = (a: unknown) => intervene(s, Intervention.parse(a));
  await god({ type: 'person', person: ada().id, ails: ['cancer', 'asthma'] }); assert.deepEqual(ailsOf(ada()), ['cancer', 'asthma']); await god({ type: 'person', person: ada().id, ails: ['asthma'], sterile: true }); assert.deepEqual(ailsOf(ada()), ['asthma']); assert.ok(ada().sterile);
  await god({ type: 'rules', illness: false }); assert.equal(s.world.rules.illness, false); const said = await store.events(s.id, { step: s.step, limit: 20 }); assert.ok(said.some((e) => e.text.includes('Krankheiten: Krebs, Asthma')) && said.some((e) => e.text.includes('Krankheiten an → aus')));
});

test('what is told of a long time keeps what matters, in order and with its day', () => {
  const w = world([{ name: 'Ada' }]), at = (day: number, text: string, weight: number): WorldEvent => ({ t: day * 1440, kind: 'action', placeId: null, actorId: null, targetId: null, text, weight });
  const l = settled(w, [at(1, 'Ada wird Mutter.', 3), at(2, 'Ada ist erkältet.', 0), ...Array.from({ length: 50 }, (_, i) => at(3 + i, `Kind ${i} wird älter.`, 1)), at(60, 'Ida stirbt.', 3)], 10);
  assert.equal(l.length, 10); assert.equal(l[0], 'Tag 2: Ada wird Mutter.'); assert.equal(l.at(-1), 'Tag 61: Ida stirbt.'); assert.ok(l.every((x) => !x.includes('erkältet')));
  assert.equal(texts('de').jump.lived('8 Monate', 'x'), 'In den letzten 8 Monaten: x'); assert.equal(texts('de').jump.lived('5 Stunden', 'x'), 'In den letzten 5 Stunden: x');
});
