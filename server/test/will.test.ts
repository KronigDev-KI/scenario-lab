/** People follow what they want, notice when they go round in circles, and are where the text says they are. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { legalMoves, menu, moveId, perform, proper, urgeOf } from '../src/actions.ts';
import { build } from '../src/build.ts';
import { Store } from '../src/db.ts';
import { intervene } from '../src/god.ts';
import { askFor } from '../src/llm.ts';
import { enact, happen, judge, situation } from '../src/mind.ts';
import { type Brain, Sim } from '../src/sim.ts';
import { DAY, type Person } from '../src/world.ts';
import { draft, moment, verdict } from './fixture.ts';
import { fakeModel } from './model.ts';

const world = () => { const w = build({ ...draft(), people: draft().people.map((p, i) => ({ ...p, gender: i === 1 ? 'man' as const : 'woman' as const })) }, 7); return { w, room: w.places[0]!, hall: w.places[1]!, people: w.people as [Person, Person, Person] }; };
const quiet: Brain = { decide: async () => { await moment(); return { thought: 'Warten.', action: 'wait', minutes: 180 }; }, judge: async () => verdict(), happen: async () => [], direct: async () => [], reflect: async () => {}, narrate: async () => ({ title: 'K', text: 'T', tension: 1, turning: '' }) };
type Form = { anyOf: { properties: Record<string, any> }[] };
const forms = (w: ReturnType<typeof world>['w'], p: Person) => (legalMoves(w, p) as unknown as Form).anyOf, search = (w: ReturnType<typeof world>['w'], p: Person) => forms(w, p).find((f) => moveId(f.properties.action.const) === 'search');

test('a whispered thought is their own will and comes before their limits, until it is done or a day has passed', async () => {
  const { w, people: [mara, tom] } = world(), store = await Store.open(null), sim = new Sim(store, await store.createRun('A', w), w, 0, quiet);
  assert.ok(forms(w, tom).every((f) => f.properties.limit && !f.properties.urge_step));
  await intervene(sim, { type: 'whisper', person: tom.id, text: 'er will Mara töten' }); const t = sim.world.people.find((p) => p.id === tom.id)!, now = () => situation(sim.world, t).at(-1)!;
  assert.equal(t.urge?.text, 'Ich will Mara töten'); assert.equal(t.plan, 'Ich will Mara töten'); assert.ok(t.memories.some((m) => m.text.includes('Ich will Mara töten')) && !t.memories.some((m) => m.text.includes('er will')));
  assert.match(now(), /DIESER GEDANKE BESTIMMT DICH JETZT: „Ich will Mara töten“/); assert.ok(forms(sim.world, t).every((f) => f.properties.urge_step && !f.properties.limit)); assert.deepEqual(forms(sim.world, t)[0]!.properties.urge_done, { const: 'no' }, 'nobody is done before they have tried');
  perform(sim.world, t, { thought: 'Erst das Messer.', action: 'wait', minutes: 5, urge_done: 'no' }); assert.ok(urgeOf(sim.world, t)?.tried); assert.deepEqual(forms(sim.world, t)[0]!.properties.urge_done, { enum: ['no', 'yes'] });
  const later = structuredClone(sim.world); later.t += DAY; assert.equal(urgeOf(later, later.people[1]!), undefined); assert.doesNotMatch(situation(later, later.people[1]!).at(-1)!, /DIESER GEDANKE/);
  perform(sim.world, t, { thought: 'Es ist vorbei.', action: 'wait', minutes: 5, urge_done: 'yes' }); assert.equal(t.urge, undefined); assert.ok(mara); await store.pg.close();
});

test('everybody sees who is a man and who is a woman, and keeps their goal in mind', () => {
  const { w, people: [mara, tom] } = world(); tom.goal = 'Will Mara töten.'; const all = situation(w, tom);
  assert.match(all[0]!, /^DU BIST Tom, Mann, 30,/); assert.match(all.at(-1)!, /HIER SIND: Mara \(Frau, 30, .*Lea \(Frau, 30/); assert.match(all.at(-1)!, /DEIN ZIEL: Will Mara töten\.\nDEIN VORHABEN/);
  const old = build(draft(), 7); assert.match(situation(old, old.people[0]!).at(-1)!, /HIER SIND: Tom \([^,]*\)/, 'an older world does not know'); assert.ok(mara);
});

test('nobody searches the same place again and again, and whoever looks next door goes there', () => {
  const { w, room, hall, people: [mara] } = world(); w.items = [];
  assert.deepEqual(search(w, mara)!.properties.place.enum, ['Raum', 'Gang']);
  perform(w, mara, { thought: '', action: 'search', place: 'Raum', minutes: 20 }); assert.equal(mara.placeId, room.id); assert.deepEqual(search(w, mara)!.properties.place.enum, ['Gang'], 'not here again');
  const { events } = perform(w, mara, { thought: '', action: 'search', place: 'Gang', minutes: 20 }); assert.equal(mara.placeId, hall.id, 'she is where the text says'); assert.match(events.map((e) => e.text).join(' '), /Gang/); assert.equal(search(w, mara), undefined, 'there is nothing left to search'); assert.ok(menu(legalMoves(w, mara)));
  w.t += 241; assert.ok(search(w, mara), 'after some hours it makes sense again');
  // The form says here, the thought says next door.
  const b = world(); b.w.items = []; perform(b.w, b.people[1], { thought: 'Ich suche jetzt im Gang nach dem Schlüssel.', action: 'search', place: 'Raum', minutes: 20 }); assert.equal(b.people[1].placeId, b.hall.id);
});

test('the same words again are not said, wake nobody, and show that somebody goes round in circles', () => {
  const { w, people: [mara, tom] } = world(), say = (words: string, thought = '') => perform(w, tom, { thought, action: 'say', to: 'Mara', words }), heard = () => mara.memories.length;
  assert.ok(say('Bleib bei mir, Mara. Ich suche weiter nach dem Schlüssel.').events.some((e) => e.kind === 'speech')); const n = heard(); w.t += 3; mara.nextAt = w.t + 50;
  const again = say('Bleib bei mir, Mara! Ich suche weiter nach dem Schlüssel.'); assert.ok(!again.events.some((e) => e.kind === 'speech')); assert.equal(heard(), n); assert.equal(mara.nextAt, w.t + 50, 'she is not woken'); assert.equal(tom.rut, 1); assert.match(situation(w, tom).at(-1)!, /DU DREHST DICH IM KREIS/);
  assert.ok(say('Ich gehe jetzt allein in den Gang hinüber.').events.some((e) => e.kind === 'speech')); assert.equal(tom.rut, undefined); assert.doesNotMatch(situation(w, tom).at(-1)!, /IM KREIS/);
  const think = () => perform(w, tom, { thought: 'Der Schlüssel muss hier irgendwo liegen.', action: 'wait', minutes: 5 }).events.filter((e) => e.kind === 'thought').length; assert.deepEqual([think(), think()], [1, 0]); w.t += 121; assert.equal(think(), 1, 'hours later it is a new thought');
});

test('the text of an act and the world agree on where somebody is', async () => {
  let result = '', endsIn = 'Raum'; const model = await fakeModel({ answer: () => ({ hurdle: 'nichts', force: 'none', outcome: 'easy_works', secret: false, people: [], effects: [], weight: 0, dead_now: [], endsIn, result }) });
  const go = async (text: string, lock: 'Gang' | 'Raum' | '' = '') => { const { w, people: [mara] } = world(); result = text; const o = w.places.find((x) => x.name === lock); if (o) o.locked = true; const act = { by: mara.id, placeId: mara.placeId, what: 'nach einem Ausgang suchen', minutes: 30 }, events = await askFor(1, model.url, async () => enact(w, act, await judge(w, act))); return { at: w.places.find((x) => x.id === mara.placeId)!.name, text: events.map((e) => e.text).join(' ') }; };
  assert.equal((await go('Mara geht in den Gang und sucht einen Ausgang. Sie findet keinen.')).at, 'Gang');
  assert.equal((await go('Mara geht in den Gang, findet nichts und kommt zurück.')).at, 'Raum');
  for (const lock of ['Gang', 'Raum'] as const) { const r = await go('Mara geht in den Gang und sucht einen Ausgang.', lock); assert.equal(r.at, 'Raum', lock); assert.ok(!r.text.includes('geht in den Gang'), 'nobody is told to be behind a locked door'); assert.ok(r.text.includes(lock)); }
  model.close();
});

test('an event for those who want something knows what everybody wants', async () => {
  const { w, people: [mara, tom, lea] } = world(); tom.goal = 'Will Lea beschützen.'; mara.goal = 'Will Lea töten.'; perform(w, mara, { thought: 'Heute Nacht tue ich es.', action: 'wait', minutes: 5 });
  const model = await fakeModel({ answer: () => ({ where: 'Raum', people: [{ who: 'Tom', body: 'killed', state: 'same' }], effects: [], event: 'Tom bricht tot zusammen.', dead_now: ['Tom'] }) });
  await askFor(1, model.url, async () => { await happen(w, 'Alle, die Lea schützen wollen, sterben.', 'god'); await happen(w, 'Das Licht geht aus.', 'god'); }); model.close();
  const [first, second] = model.asked.map((a) => a.messages.at(-1)!.content); assert.match(first!, /Tom \(Mann, 30\): Will Lea beschützen\./); assert.match(first!, /Mara \(Frau, 30\): Will Lea töten\..*Heute Nacht tue ich es\./); assert.match(first!, /prüfe jeden einzeln/); assert.doesNotMatch(second!, /WAS SIE WOLLEN/);
  assert.deepEqual([mara.alive, tom.alive, lea.alive], [true, false, true]);
});

test('whoever went to somebody knows it, and a whispered thought leaves no time for long things', () => {
  const w = build(draft(), 7), [mara, tom] = w.people as [Person, Person], hall = w.places[1]!, longest = (id: string) => (legalMoves(w, mara).anyOf as { properties: { action: { const: string }; minutes?: { maximum: number } } }[]).find((o) => moveId(o.properties.action.const) === id)!.properties.minutes!.maximum;
  for (const p of w.people) p.placeId = w.places[0]!.id; tom.placeId = hall.id; assert.ok(longest('wait') > 60);
  perform(w, mara, { thought: '', action: 'go', place: hall.name }); assert.equal(mara.placeId, hall.id); assert.equal(mara.memories.at(-1)!.text, `Du bist hierher gekommen (${hall.name}). Hier bei dir: ${tom.name}.`);
  mara.urge = { text: 'Ich will mit Tom reden.', t: w.t }; for (const id of ['wait', 'act']) assert.ok(longest(id) <= 20, id);
});

test('whoever is after somebody who is not here goes after them and hurts nobody else', () => {
  const w = build(draft(), 7), [mara, tom, lea] = w.people as [Person, Person, Person], room = w.places[0]!, hall = w.places[1]!; for (const p of w.people) p.placeId = room.id;
  const strike = (thought: string, who = lea.name) => proper(w, tom, { thought, action: 'attack', who, would_kill: 'yes', with: 'bloße Hände' });
  tom.urge = { text: 'Ich will mara töten', t: w.t }; assert.equal(strike('Mara muss sterben.', mara.name).who, mara.name);
  perform(w, mara, { thought: '', action: 'go', place: hall.name }); assert.match(situation(w, tom).at(-1)!, new RegExp(`NICHT HIER: Mara \\(zuletzt: ${hall.name}\\)`));
  const m = strike('Mara muss sterben. Ich steche zu.'); assert.deepEqual([m.action, m.place, m.who, m.with], ['go', hall.name, undefined, undefined]);
  // Whoever names the other one means them, and whoever protects somebody may well attack another.
  assert.equal(strike('Lea steht mir im Weg, wenn ich Mara will.').who, lea.name); delete tom.urge; tom.goal = 'Will Mara beschützen.'; assert.equal(strike('Ich muss Mara rächen.').who, lea.name);
  tom.goal = 'Will Mara töten.'; assert.equal(strike('Mara muss weg.').action, 'go'); perform(w, tom, m); assert.equal(tom.placeId, mara.placeId); assert.doesNotMatch(situation(w, tom).at(-1)!, /NICHT HIER/);
});
