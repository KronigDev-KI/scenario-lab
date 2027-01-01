import assert from 'node:assert/strict';
import { test } from 'node:test';
import { legalMoves, menu, moveId, perform } from '../src/actions.ts';
import { build, type DraftInput, DraftSchema } from '../src/build.ts';
import { Store } from '../src/db.ts';
import { hasKey, keysOf, putKey, setDoor, shutIn } from '../src/doors.ts';
import { exportWorld } from '../src/export.ts';
import { Intervention, intervene } from '../src/god.ts';
import { askFor } from '../src/llm.ts';
import { layout, SIDES } from '../src/map.ts';
import { type Act, addPlace, applyEffects, enact, judge, situation } from '../src/mind.ts';
import { Sim } from '../src/sim.ts';
import type { Person, Place, World, WorldEvent } from '../src/world.ts';
import { draft, verdict } from './fixture.ts';
import { fakeModel } from './model.ts';

/** A cellar behind the room, locked, and the hall on the other side. */
const locked = (key: NonNullable<DraftInput['places'][number]['lock']>['key']): DraftInput => { const d = draft(); d.places.push({ name: 'Keller', description: 'dunkel', indoor: true, ground: 'stone', size: 1, props: [], exits: ['Raum'], facts: [], lock: { key } }); return d; };
const world = (key: Parameters<typeof locked>[0] = null) => { const w = build(DraftSchema.parse(locked(key)), 7), [room, hall, cellar] = w.places as [Place, Place, Place]; return { w, room, hall, cellar, people: w.people as [Person, Person, Person] }; };
const act = (p: Person, what = 'etwas'): Act => ({ by: p.id, placeId: p.placeId, what, minutes: 30 });
const moves = (w: World, p: Person) => menu(legalMoves(w, p)).split(', ').map(moveId);
const goals = (w: World, p: Person, id: string) => ((legalMoves(w, p).anyOf as { properties: { action: { const: string }; place?: { enum: string[] } } }[]).find((o) => moveId(o.properties.action.const) === id)?.properties.place?.enum ?? []);
const thinks = { thought: '' };
const said = (p: Person, x: string) => p.memories.some((m) => m.text.includes(x));

test('nobody gets through a locked door without the key, in neither direction', () => {
  const { w, room, cellar, people: [mara, tom] } = world(); tom.placeId = cellar.id;
  assert.deepEqual(goals(w, mara, 'go'), ['Gang']); assert.ok(!moves(w, tom).includes('go')); assert.ok(!moves(w, mara).includes('unlock'));
  perform(w, mara, { ...thinks, action: 'go', place: 'Keller' }); assert.equal(mara.placeId, room.id); assert.ok(said(mara, 'Dort ist abgeschlossen: Keller'));
  // A free act does not walk through it either, and does not lead around it.
  enact(w, act(mara), verdict({ result: 'Mara geht in den Keller.', endsIn: 'Keller' })); assert.equal(mara.placeId, room.id); assert.equal(room.exits.length, 2);
  enact(w, act(tom), verdict({ result: 'Tom geht.', endsIn: 'Garten', newPlace: { name: 'Garten', description: 'grün', ground: 'grass', indoor: false } })); assert.equal(tom.placeId, cellar.id); assert.equal(w.places.length, 3);
  assert.ok(shutIn(w, tom) && !shutIn(w, mara));
});

test('people see that a door is shut, but not where the key is', () => {
  const { w, people: [mara, tom, lea] } = world({ place: 'Gang', hidden: true }), sees = (p: Person) => situation(w, p).at(-1)!;
  assert.match(sees(mara), /WEGE VON HIER: Gang, Keller \(abgeschlossen\)/); assert.ok(!sees(mara).includes('Schlüssel (Keller)'));
  putKey(w, w.places[2]!, { person: tom.id });
  assert.match(sees(tom), /Keller \(abgeschlossen, du hast den Schlüssel\)/); assert.match(sees(lea), /Keller \(abgeschlossen\)/); assert.ok(!sees(lea).includes('Schlüssel'));
});

test('a key is a thing: it is found, given and stolen, and it opens and locks', () => {
  const { w, room, hall, cellar, people: [mara, tom, lea] } = world({ place: 'Gang', hidden: true }); mara.placeId = hall.id; lea.placeId = cellar.id;
  for (let n = 0; n < 60 && !w.items.some((i) => i.opens && !i.hiddenBy); n++) perform(w, mara, { ...thinks, action: 'search', minutes: 90 });
  const name = keysOf(w, cellar)[0]!.name; perform(w, mara, { ...thinks, action: 'take', item: name, amount: 1 }); assert.ok(hasKey(w, mara, cellar));
  assert.ok(!moves(w, mara).includes('unlock'), 'the door is not here'); perform(w, mara, { ...thinks, action: 'go', place: 'Raum' });
  assert.deepEqual(goals(w, mara, 'unlock'), ['Keller']); perform(w, mara, { ...thinks, action: 'unlock', place: 'Keller' });
  assert.equal(cellar.locked, false); assert.ok(said(tom, 'Mara hat aufgeschlossen: Keller') && said(lea, 'Hier ist jetzt offen')); assert.deepEqual(goals(w, lea, 'go'), ['Raum']);
  perform(w, mara, { ...thinks, action: 'lock', place: 'Keller' }); assert.equal(cellar.locked, true); assert.ok(shutIn(w, lea));
  // Whoever has it walks in, and leaves the door open behind them.
  enact(w, act(tom, 'Ich stehle den Schlüssel'), verdict({ result: 'Tom nimmt Mara den Schlüssel ab.', effects: [{ kind: 'takes', name, qty: 1 }] })); assert.ok(hasKey(w, tom, cellar) && !hasKey(w, mara, cellar));
  assert.ok(goals(w, tom, 'go').includes('Keller')); const { events } = perform(w, tom, { ...thinks, action: 'go', place: 'Keller' }); assert.equal(tom.placeId, cellar.id); assert.equal(cellar.locked, false); assert.ok(events.some((e) => e.text === 'Tom schließt auf: Keller'));
  perform(w, tom, { ...thinks, action: 'lock', place: 'Keller' }); assert.ok(!shutIn(w, tom) && shutIn(w, lea)); assert.equal(keysOf(w, cellar).length, 1); assert.equal(room.locked, undefined);
});

test('a key that slips out of a pocket lies there until somebody finds it', () => {
  const { w, room, cellar, people: [mara, tom] } = world(); const { name } = putKey(w, cellar, { person: mara.id });
  enact(w, act(mara, 'Ich räume auf'), verdict({ result: 'Mara räumt auf. Dabei rutscht ihr der Schlüssel aus der Tasche.', effects: [{ kind: 'item_gone', name, qty: 1 }] }));
  assert.ok(!hasKey(w, mara, cellar)); assert.deepEqual(keysOf(w, cellar).map((k) => [k.placeId, k.hiddenBy]), [[room.id, 'world']]);
  for (let n = 0; n < 60 && keysOf(w, cellar)[0]!.hiddenBy; n++) perform(w, tom, { ...thinks, action: 'search', minutes: 90 });
  assert.equal(keysOf(w, cellar)[0]!.hiddenBy, null); putKey(w, cellar, { person: tom.id });
  enact(w, act(tom, 'Ich zerbreche den Schlüssel'), verdict({ result: 'Tom bricht den Schlüssel entzwei.', effects: [{ kind: 'item_gone', name, qty: 1 }] })); assert.equal(keysOf(w, cellar).length, 0);
});

test('everybody knows the rooms of their world, and a new one only once they have heard of it', () => {
  const { w, room, hall, people: [mara, tom] } = world(), sees = (p: Person) => situation(w, p).at(-1)!; mara.placeId = hall.id;
  assert.match(sees(mara), /WEITER WEG: Keller\n/); assert.ok(!sees(tom).includes('WEITER WEG'));
  addPlace(w, { name: 'Sauna', description: 'heiß', ground: 'wood', indoor: true, size: 1 }, [room]); assert.ok(!sees(mara).includes('Sauna')); assert.match(sees(tom), /WEGE VON HIER: .*Sauna/);
  mara.memories.push({ t: w.t, text: 'Tom zu dir: „Da ist jetzt eine Sauna.“', weight: 2, turn: mara.turn }); assert.match(sees(mara), /WEITER WEG: Keller, Sauna\n/);
});

test('without a key only force helps, and then the room is really open', () => {
  const { w, room, cellar, people: [mara, tom, lea] } = world(); lea.placeId = cellar.id;
  enact(w, act(mara, 'Ich breche die Tür auf'), verdict({ outcome: 'risky_fails', opens_door: 'Keller', door_after: 'broken', result: 'Mara rutscht ab.', endsIn: 'Keller' })); assert.ok(cellar.locked && mara.placeId === room.id);
  enact(w, act(mara, 'Ich breche die Tür auf'), verdict({ outcome: 'risky_works', opens_door: 'Keller', door_after: 'broken', result: 'Die Tür bricht auf.', endsIn: 'Keller' }));
  assert.equal(cellar.locked, undefined); assert.equal(mara.placeId, cellar.id); assert.ok(cellar.facts.includes('Die Tür ist aufgebrochen.')); assert.ok(said(lea, 'Tür von außen aufbekommen')); assert.deepEqual(goals(w, tom, 'go'), ['Gang', 'Keller']);
  // The key to a broken lock is good for nothing.
  putKey(w, cellar, { person: tom.id }); delete cellar.locked; assert.ok(!moves(w, tom).includes('lock'));
});

test('whoever has the key and locks up in the course of an act has really locked up', async () => {
  const { w, room, cellar, people: [mara, tom, lea] } = world(); lea.placeId = cellar.id; putKey(w, cellar, { person: mara.id }); setDoor(w, cellar, 'open');
  enact(w, act(mara, 'Ich sehe im Keller nach'), verdict({ result: 'Mara sieht nach den Kisten. Sie schließt den Keller hinter sich ab.', endsIn: 'Raum', doors_after: { Keller: 'locked' } }));
  assert.equal(cellar.locked, true); assert.equal(mara.placeId, room.id); assert.ok(shutIn(w, lea) && said(lea, 'abgeschlossen'));
  enact(w, act(mara), verdict({ result: 'Mara geht in den Keller und schließt sich ein.', endsIn: 'Keller', doors_after: { Keller: 'locked' } })); assert.deepEqual([mara.placeId, cellar.locked], [cellar.id, true]); mara.placeId = room.id;
  enact(w, act(tom), verdict({ result: 'Tom schließt auf.', doors_after: { Keller: 'open' } })); assert.equal(cellar.locked, true, 'he has no key');
  enact(w, act(mara), verdict({ outcome: 'risky_fails', result: 'Es klemmt.', doors_after: { Keller: 'open' } })); assert.equal(cellar.locked, true);
  const asked: any[] = [], model = await fakeModel({ answer: (a) => { asked.push(a); return { doors_after: { Keller: 'open' }, force: 'none', outcome: 'easy_works', secret: false, people: [], effects: [], endsIn: 'Raum', weight: 0, result: 'x', dead_now: [] }; } });
  await askFor(1, model.url, async () => { await judge(w, act(mara)); await judge(w, act(tom)); }); model.close();
  assert.deepEqual(asked.map((a) => 'doors_after' in a.response_format.json_schema.schema.anyOf[0].properties), [true, false]); assert.match(JSON.stringify(asked[0].messages), /hat den Schlüssel zu Keller \(abgeschlossen\)/);
});

test('a key can be hidden after locking up, but not behind the door it has locked', () => {
  const one = world(), key = putKey(one.w, one.cellar, { person: one.people[0].id }); setDoor(one.w, one.cellar, 'open');
  enact(one.w, act(one.people[0]), verdict({ result: 'Mara schließt den Keller ab und schiebt den Schlüssel unter den Teppich.', effects: [{ kind: 'puts', name: key.name, qty: 1, hidden: true }], doors_after: { Keller: 'locked' } })); assert.deepEqual([one.cellar.locked, keysOf(one.w, one.cellar).map((i) => [i.placeId, i.ownerId])], [true, [[one.room.id, null]]]);
  const two = world(), k = putKey(two.w, two.cellar, { person: two.people[0].id }); setDoor(two.w, two.cellar, 'open'); two.people[0].placeId = two.cellar.id;
  enact(two.w, act(two.people[0]), verdict({ result: 'Mara legt den Schlüssel in den Keller, geht hinaus und schließt ab. Der Schlüssel liegt jetzt dort.', endsIn: 'Raum', effects: [{ kind: 'puts', name: k.name, qty: 1, hidden: true }], doors_after: { Keller: 'locked' } })); assert.deepEqual([two.cellar.locked, keysOf(two.w, two.cellar)[0]!.ownerId, two.people[0].placeId], [true, two.people[0].id, two.room.id]); assert.match(two.w.people[0]!.memories.at(-1)!.text, /schließt ab\. Den Schlüssel hat Mara noch bei sich\.$/);
});

test('the form asks for a side of the door, for what is pocketed, and says which door has no lock', async () => {
  const answers: object[] = [], asked: any[] = [], model = await fakeModel({ answer: (a) => { asked.push(a); return { hurdle: 'nichts', force: 'none', outcome: 'easy_works', secret: false, people: [], effects: [], weight: 0, dead_now: [], endsIn: 'Raum', result: 'Mara tut es.', ...answers.shift() }; } });
  const { w, room, cellar, people: [mara] } = world({ person: 'Mara' }), go = (what: string, o: object) => { answers.push(o); return askFor(1, model.url, async () => { const v = await judge(w, act(mara, what)); enact(w, act(mara, what), v); return v; }); }, form = () => asked.at(-1).response_format.json_schema.schema.anyOf[0].properties;
  setDoor(w, cellar, 'open'); mara.placeId = cellar.id; await go('Ich gehe hinaus und schließe ab', { endsIn: 'Keller', doors_after: { Keller: 'locked_from_outside' } }); assert.deepEqual([mara.placeId, cellar.locked], [room.id, true], 'whoever locks from outside is outside');
  mara.placeId = cellar.id; setDoor(w, cellar, 'open'); await go('Ich schließe mich ein', { endsIn: 'Keller', doors_after: { Keller: 'locked_from_inside' } }); assert.deepEqual([mara.placeId, cellar.locked], [cellar.id, true]); mara.placeId = room.id;
  await go('Ich hole mir ein Küchenmesser', { has_after: { 'Dose (vorher 0)': 1 }, pocketed: ['Küchenmesser'], result: 'Mara nimmt ein Küchenmesser aus der Schublade.' }); await go('Ich hole mir eine Pistole', { pocketed: ['Pistole'], result: 'Mara nimmt eine Pistole aus der Schublade.' }); assert.equal(Object.keys(form()).at(-1), 'pocketed', 'asked once the text is written'); assert.deepEqual(w.items.filter((i) => i.ownerId === mara.id && !i.opens).map((i) => i.name), ['Küchenmesser'], 'no pistol in a drawer, and no tin nobody spoke of');
  await go('Ich suche den Schlüssel für den Gang und schließe auf', {}); assert.match(JSON.stringify(asked.at(-1).messages), /NICHT ABGESCHLOSSEN: Gang \(ohne Schloss\)/); await go('Ich gehe in den Gang', {}); assert.doesNotMatch(JSON.stringify(asked.at(-1).messages), /NICHT ABGESCHLOSSEN/);
  // Whatever the text claims, a door without a lock is only shut. Where the text knows that itself, nothing is added.
  assert.match((await go('Ich schließe die Tür zum Gang ab', { result: 'Mara schließt die Tür zum Gang ab.' })).result, /ab\. Die Tür ist aber nur zu: Gang hat kein Schloss\.$/); assert.equal((await go('Ich schließe den Gang ab', { result: 'Mara will abschließen, aber die Tür hat kein Schloss.' })).result, 'Mara will abschließen, aber die Tür hat kein Schloss.');
  model.close();
});

test('whoever bolts a door holds everybody behind it, and a bolted door is no trap', async () => {
  let answer: object = {}; const model = await fakeModel({ answer: () => ({ hurdle: 'nichts', force: 'none', outcome: 'easy_works', secret: false, people: [], effects: [], weight: 1, dead_now: [], endsIn: 'Gang', shuts_in: 'Raum', ...answer }) });
  const go = async (o: object, what = 'Ich gehe hinaus und verriegele die Tür') => { const { w, people } = world(), [mara] = people; w.items.push({ id: 'bomb', name: 'Sprengladung', kind: 'weapon', qty: 1, placeId: null, ownerId: mara.id, hiddenBy: null }, { id: 'rope', name: 'Seil', kind: 'tool', qty: 1, placeId: null, ownerId: mara.id, hiddenBy: null }); answer = o; await askFor(1, model.url, async () => enact(w, act(mara, what), await judge(w, act(mara, what)))); return { w, people }; };
  const trap = { goes_off: 'someone_enters', what: 'Die verriegelte Tür', place: 'Raum', item: 'Sprengladung' };
  const a = await go({ result: 'Mara verriegelt die Tür. Tom und Lea sitzen fest.', later: trap }); assert.ok(a.people.slice(1).every((p) => shutIn(a.w, p)) && !shutIn(a.w, a.people[0])); assert.equal(a.w.traps?.length ?? 0, 0); assert.ok(a.w.items.some((i) => i.id === 'bomb' && i.ownerId === a.people[0].id), 'nobody has touched the charge');
  const b = await go({ result: 'Mara spannt das Seil vor die Tür und verriegelt sie.', later: { ...trap, what: 'Ein Seil vor der Tür', item: 'Seil' } }, 'Ich spanne das Seil vor die Tür und verriegele sie'); assert.equal(b.w.traps?.length, 1); assert.ok(shutIn(b.w, b.people[1]));
  const c = await go({ shuts_in: '-', endsIn: 'Raum', result: 'Mara wartet.' }); assert.ok(!c.people.some((p) => shutIn(c.w, p)));
  model.close();
});

test('a locked room and somebody locked in are two things that agree', () => {
  const { w, room, cellar, people: [mara, tom] } = world({ person: 'Mara' }); setDoor(w, cellar, 'open'); tom.placeId = cellar.id; mara.placeId = cellar.id;
  enact(w, act(mara), verdict({ people: [{ who: 'Tom', body: 'unharmed', state: 'locked_in', saw_who: true }], result: 'Mara schließt Tom ein.', endsIn: 'Raum' }));
  assert.ok(shutIn(w, tom)); assert.equal(mara.placeId, room.id); assert.equal(tom.placeId, cellar.id);
  // An open door lets out whoever was locked in, in whichever way.
  tom.locked = cellar.id; setDoor(w, cellar, 'open'); assert.ok(!shutIn(w, tom) && !tom.locked); assert.ok(moves(w, tom).includes('go'));
});

test('a hole in the wall is a way in, and nobody conjures up a key', () => {
  const { w, room, hall, cellar, people: [mara] } = world();
  applyEffects(w, [{ kind: 'item_new', name: 'Kellerschlüssel', qty: 1, type: 'tool' }, { kind: 'path_open', from: 'Raum', to: 'Keller' }], room.id, mara); assert.equal(w.items.length, 2); assert.equal(cellar.locked, true);
  applyEffects(w, [{ kind: 'path_open', from: 'Gang', to: 'Keller' }], hall.id, mara); assert.equal(cellar.locked, false);
  applyEffects(w, [{ kind: 'door', place: 'Gang', now: 'locked' }, { kind: 'key', opens: 'Gang', at: 'Lea', hidden: false }, { kind: 'item_new', name: 'Kellerschlüssel', qty: 1, type: 'tool' }], room.id, null);
  assert.equal(hall.locked, true); assert.ok(hasKey(w, w.people[2]!, hall)); assert.equal(keysOf(w, cellar).length, 1, 'a key that an event brings fits');
});

test('a new place finds room on the side that was asked for, or says that there is none', () => {
  for (const side of SIDES) {
    const w = build(draft(), 1), [room] = w.places as [Place], before = structuredClone(w.places), { place: o, there } = addPlace(w, { name: 'Sauna', description: 'heiß', ground: 'wood', indoor: true }, [room], side);
    assert.deepEqual(w.places.slice(0, -1).map((p) => [p.x, p.y, p.w, p.h]), before.map((p) => [p.x, p.y, p.w, p.h]));
    const lies = o.x >= room.x + room.w - 0.01 ? 'east' : o.x + o.w <= room.x + 0.01 ? 'west' : o.y >= room.y + room.h - 0.01 ? 'south' : 'north'; assert.equal(there, lies === side, side);
  }
  // Built in on all sides but one.
  const box = (id: string, exits: string[] = []) => ({ id, x: 0, y: 0, w: 5, h: 4, indoor: true, ground: 'wood' as const, exits }), all = [box('a', ['b', 'c', 'd', 'e']), box('b'), box('c'), box('d'), box('e')]; layout(all);
  const taken = SIDES.filter((side) => { const w = { places: structuredClone(all).map((p) => ({ ...p, name: p.id })), nextId: 9 } as unknown as World; return !addPlace(w, { name: 'n', description: '', ground: 'wood', indoor: true }, [w.places[0]!], side).there; });
  assert.ok(taken.length >= 3);
});

test('everything the user changes is on the timeline, and says what it was', async () => {
  const store = await Store.open(null), w = build(locked(null), 7), id = await store.createRun('A', w), sim = new Sim(store, id, w, 0), [mara, tom] = w.people as [Person, Person], cellar = () => sim.world.places[2]!;
  const change = (a: Intervention) => intervene(sim, Intervention.parse(a));
  await change({ type: 'person', person: tom.id, hunger: 70, goal: 'Raus hier' }); await change({ type: 'person', person: tom.id, placeId: w.places[1]!.id }); await change({ type: 'relation', from: mara.id, to: tom.id, value: 40, note: 'mag ihn' });
  await change({ type: 'item', name: 'Seil', kind: 'tool', qty: 2, person: mara.id }); await change({ type: 'removeItem', item: sim.world.items.find((i) => i.name === 'Seil')!.id }); await change({ type: 'rules', pace: 'fast', death: false }); await change({ type: 'rules', death: false });
  await change({ type: 'lock', place: cellar().id, locked: true, key: { person: mara.id } }); assert.ok(hasKey(sim.world, sim.world.people[0]!, cellar())); await change({ type: 'lock', place: cellar().id, locked: true, key: null }); assert.equal(keysOf(sim.world, cellar()).length, 0); await change({ type: 'lock', place: cellar().id, locked: false });
  assert.equal(cellar().locked, undefined); await change({ type: 'kill', person: tom.id, cause: 'Herz' });
  const marks = await store.marks(id, sim.step), mine = marks.filter((m) => m.kind === 'god').map((m) => m.text);
  assert.deepEqual(mine, ['Tom: Hunger 25 → 70, Ziel: „Raus hier“', 'Tom: versetzt Raum → Gang', 'Mara über Tom: 0 → 40, „mag ihn“', '2× Seil für Mara', '2× Seil entfernt (Mara)', 'Regeln: Tempo Normal → Zeitraffer, Sterben an → aus', 'Keller abgeschlossen, Schlüssel bei Mara', 'Keller abgeschlossen, kein Schlüssel', 'Keller aufgeschlossen', 'Du lässt Tom sterben: Herz']);
  assert.ok(marks.some((m) => m.kind === 'death')); assert.equal(marks.find((m) => m.text.startsWith('Mara über Tom'))!.delta, 40);
  // They stay, however much happens afterwards, and a branch and the export have them too.
  const twin = (await store.branch(id, sim.step, 'B'))!; assert.equal((await store.marks(twin, sim.step)).filter((m) => m.kind === 'god').length, mine.length);
  let file = ''; for await (const part of exportWorld(store, id)) file += part; assert.equal((JSON.parse(file) as { steps: { events: { kind: string }[] }[] }).steps.flatMap((s) => s.events).filter((e) => e.kind === 'god').length, mine.length);
  await store.pg.close();
});

test('people notice what the user gives them and takes from them, and keep quiet about what stays', async () => {
  const store = await Store.open(null), w = build(locked(null), 7), id = await store.createRun('A', w), sim = new Sim(store, id, w, 0), change = (a: Intervention) => intervene(sim, Intervention.parse(a)), mara = () => sim.world.people[0]!, count = (x: string) => mara().memories.filter((m) => m.text.includes(x)).length, cellar = w.places[2]!.id, key = (to: object | null) => change({ type: 'lock', place: cellar, locked: true, key: to } as Intervention);
  await change({ type: 'item', name: 'Seil', kind: 'tool', qty: 1, person: mara().id }); await change({ type: 'removeItem', item: sim.world.items.find((i) => i.name === 'Seil')!.id }); assert.ok(count('nicht mehr bei dir: Seil') === 1);
  await key({ person: mara().id }); await key({ person: mara().id }); assert.equal(count('plötzlich Schlüssel (Keller)'), 1); assert.equal(count('nicht mehr bei dir: Schlüssel'), 0);
  await key({ place: w.places[1]!.id, hidden: true }); assert.equal(count('nicht mehr bei dir: Schlüssel'), 1); await key(null); assert.equal(count('nicht mehr bei dir: Schlüssel'), 1);
});

test('a new room comes into being at once, or has always been there', async () => {
  let reply: () => unknown = () => ({}); const model = await fakeModel({ answer: () => reply() }), store = await Store.open(null), w = build(draft(), 7), sim = new Sim(store, await store.createRun('A', w), w, 0, undefined, model.url), [room, hall] = w.places as [Place, Place], lea = w.people[2]!; lea.placeId = hall.id;
  const site = (over = {}) => ({ name: 'Sauna', indoor: true, ground: 'wood', size: 2, description: 'Eine heiße Kammer mit zwei Bänken.', props: ['bench'], notice: 'Eine Tür entsteht in der Wand.', ...over });
  reply = () => site();
  await intervene(sim, { type: 'place', text: 'Eine Sauna', exits: [room.id], always: false, lock: { key: { person: w.people[0]!.id } } });
  let o = sim.world.places[2]!; assert.deepEqual([o.name, o.locked, o.exits], ['Sauna', true, [room.id]]); assert.ok(hasKey(sim.world, sim.world.people[0]!, o));
  assert.ok(said(sim.world.people[1]!, 'Eine Tür entsteht in der Wand.') && !said(sim.world.people[2]!, 'Sauna'));
  reply = () => site({ name: 'Dachboden' });
  await intervene(sim, { type: 'place', text: 'Ein Dachboden', exits: [room.id, hall.id], always: true, ground: 'carpet', size: 1 });
  o = sim.world.places[3]!; assert.equal(o.exits.length, 2); assert.ok(sim.world.people.every((p) => said(p, 'Das kennst du seit jeher: Dachboden')) && !said(sim.world.people[1]!, 'entsteht in der Wand. Dachboden')); assert.equal(o.ground, 'carpet');
  await assert.rejects(intervene(sim, { type: 'place', text: 'x', name: 'sauna', exits: [room.id], always: true }), /duplicate/);
  // An event that asks for a room gets one, and at the limit it says so.
  reply = () => ({ new_places: [{ name: 'Weinkeller', next_to: 'Gang', description: 'kühl', ground: 'stone', indoor: true, size: 1, locked: false }], where: 'Gang', people: [], effects: [], event: 'Hinter dem Regal öffnet sich ein Weinkeller.', dead_now: [] });
  await intervene(sim, { type: 'event', text: 'Hinter dem Gang ist jetzt ein Weinkeller.' }); assert.deepEqual(sim.world.places.at(-1)!.exits, [hall.id]);
  while (sim.world.places.length < 16) addPlace(sim.world, { name: 'Zimmer', description: '', ground: 'wood', indoor: true }, [sim.world.places.at(-1)!]);
  await assert.rejects(intervene(sim, { type: 'place', text: 'x', exits: [sim.world.places[0]!.id], always: true }), /places_full/);
  reply = () => ({ asks_for_new_place: true, where: 'Gang', people: [], effects: [], event: 'Da ist ein Raum.', dead_now: [] });
  await assert.rejects(intervene(sim, { type: 'event', text: 'Noch ein Raum' }), /places_full/);
  await model.close(); await store.pg.close();
});

test('what the user did in a world from before 0.4 is found again, and nothing falls off the timeline', async () => {
  const { w, people: [mara, tom] } = world(), store = await Store.open(null), id = await store.createRun('A', w); let n = 0;
  const step = async (...events: Partial<WorldEvent>[]) => { const b = structuredClone(w); w.t += 1; await store.append(id, ++n, b, w, events.map((e) => ({ t: w.t, kind: 'action', placeId: null, actorId: mara.id, targetId: null, text: 'x', weight: 1, ...e }))); };
  await step({ kind: 'relation', targetId: tom.id, text: 'mag ihn', delta: 40 }); await step({ kind: 'god', text: 'Mara wurde verändert.' }); await step({ kind: 'death', text: 'Tom stirbt. Ursache: plötzlicher Tod. Ort: Raum.', weight: 3 });
  // A feeling that came of somebody's own thought is not of the user's making, however strong it is.
  await step({ kind: 'thought', text: 'Ich hasse ihn.' }, { kind: 'relation', targetId: tom.id, text: 'hat mich verraten', delta: -30, weight: 2 }); await step({ kind: 'death', text: 'Lea stirbt. Ursache: Hunger. Ort: Raum.', weight: 3 });
  await step(...Array.from({ length: 1100 }, (_, i) => ({ kind: 'world' as const, weight: 2, text: `${i}` })));
  const marks = await store.marks(id, n), of = (k: string) => marks.filter((m) => m.kind === k);
  assert.deepEqual(of('god').map((m) => m.text), ['Mara wurde verändert.', 'Tom stirbt. Ursache: plötzlicher Tod. Ort: Raum.']); assert.deepEqual(of('relation').map((m) => m.text), ['mag ihn']); assert.equal(of('world').length, 1000);
  assert.deepEqual((await store.marks(id, 5)).map((m) => `${m.kind} ${m.step}`), ['relation 1', 'god 2', 'death 3', 'god 3', 'death 5']); await store.pg.close();
});

test('a key that lies in sight turns in the door as well, and is in the hand of whoever used it', async () => {
  const { w, room, cellar, people: [mara, tom] } = world(), key = putKey(w, cellar, { place: room.id }), say = async (p: Person) => { const asked: any[] = [], model = await fakeModel({ answer: (a) => { asked.push(a); return { hurdle: 'nichts', force: 'none', outcome: 'easy_works', secret: false, people: [], effects: [], weight: 0, dead_now: [], endsIn: 'Raum', result: 'x' }; } }); await askFor(1, model.url, () => judge(w, act(p, 'Ich nehme den Schlüssel und sehe im Keller nach'))); model.close(); return JSON.stringify(asked[0]); };
  setDoor(w, cellar, 'locked'); const text = await say(mara); assert.match(text, /hat den Schlüssel zu Keller \(abgeschlossen, der Schlüssel liegt hier\)/); assert.doesNotMatch(text, /VERSCHLOSSEN: Keller/);
  enact(w, act(mara), verdict({ result: 'Mara schließt auf und geht in den Keller.', endsIn: 'Keller', doors_after: { Keller: 'open' } })); assert.deepEqual([mara.placeId, cellar.locked, keysOf(w, cellar).map((i) => i.ownerId)], [cellar.id, false, [mara.id]]);
  // She hides it, fetches it from there and locks up behind her, all in one go.
  Object.assign(keysOf(w, cellar)[0]!, { ownerId: null, placeId: cellar.id, hiddenBy: mara.id }); enact(w, act(mara), verdict({ result: 'Mara holt den Schlüssel aus dem Versteck, geht hinaus und schließt ab.', endsIn: 'Raum', doors_after: { Keller: 'locked' } })); assert.deepEqual([mara.placeId, cellar.locked, keysOf(w, cellar).map((i) => i.ownerId)], [room.id, true, [mara.id]]);
  // Where somebody else has hidden it, nobody uses it.
  Object.assign(keysOf(w, cellar)[0]!, { ownerId: null, placeId: room.id, hiddenBy: mara.id }); tom.placeId = room.id; assert.match(await say(tom), /VERSCHLOSSEN: Keller/); enact(w, act(tom), verdict({ result: 'Tom schließt auf.', endsIn: 'Keller', doors_after: { Keller: 'open' } })); assert.deepEqual([cellar.locked, tom.placeId, keysOf(w, cellar)[0]!.ownerId], [true, room.id, null]); assert.ok(key);
});

test('doors and things further away count too, and a key pulled out of a pocket is stolen and not lost', () => {
  const { w, room, cellar, people: [mara, tom] } = world({ person: 'Mara' }), hall = w.places.find((o) => o.name === 'Gang')!; w.items.push({ id: 'b', name: 'Brief', kind: 'other', qty: 1, placeId: null, ownerId: mara.id, hiddenBy: null }); setDoor(w, cellar, 'open');
  const brief = () => { const i = w.items.find((x) => x.name === 'Brief')!; return [i.placeId, i.ownerId, i.hiddenBy]; };
  enact(w, act(mara), verdict({ result: 'Mara bringt den Brief in den Gang, versteckt ihn dort und kommt zurück.', endsIn: 'Raum', effects: [{ kind: 'puts', name: 'Brief', qty: 1, hidden: true, place: 'Gang' }] })); assert.deepEqual([brief(), mara.placeId], [[hall.id, null, mara.id], room.id]);
  // Fetched is not used up, whatever the form says.
  mara.placeId = hall.id; enact(w, act(mara), verdict({ result: 'Mara holt den Brief aus dem Versteck.', endsIn: 'Gang', effects: [{ kind: 'item_gone', name: 'Brief', qty: 1 }] })); assert.ok(w.items.some((x) => x.name === 'Brief'));
  // From here the cellar is two rooms away.
  assert.ok(!hall.exits.includes(cellar.id)); enact(w, act(mara), verdict({ result: 'Mara geht zum Keller, schließt ab und kommt zurück.', endsIn: 'Gang', doors_after: { Keller: 'locked' } })); assert.deepEqual([cellar.locked, mara.placeId], [true, hall.id]);
  tom.placeId = hall.id; enact(w, act(tom), verdict({ result: 'Tom redet mit Mara und zieht ihr dabei den Schlüssel (Keller) aus der Tasche.', endsIn: 'Gang', effects: [{ kind: 'item_gone', name: 'Schlüssel (Keller)', qty: 1 }] })); assert.deepEqual(keysOf(w, cellar).map((i) => [i.ownerId, i.placeId]), [[tom.id, null]]);
  mara.placeId = hall.id; enact(w, act(mara, 'Ich ziehe Tom heimlich den Schlüssel aus der Tasche'), verdict({ result: 'Unbemerkt gleitet Mara der Schlüssel aus Toms Tasche in die Hand.', endsIn: 'Gang', effects: [{ kind: 'item_gone', name: 'Schlüssel (Keller)', qty: 1 }] })); assert.equal(keysOf(w, cellar)[0]!.ownerId, mara.id); Object.assign(keysOf(w, cellar)[0]!, { ownerId: tom.id });
  enact(w, act(mara), verdict({ outcome: 'risky_fails', result: 'Mara greift nach Tom. Dabei rutscht ihm der Schlüssel (Keller) aus der Tasche.', endsIn: 'Gang', effects: [{ kind: 'item_gone', name: 'Schlüssel (Keller)', qty: 1 }] })); assert.deepEqual(keysOf(w, cellar).map((i) => [i.ownerId, i.placeId, i.hiddenBy]), [[null, hall.id, 'world']]);
  // A theft that fails leaves the key where it is, and one that works is told with the sentence about it, whoever that begins with.
  Object.assign(keysOf(w, cellar)[0]!, { ownerId: tom.id, placeId: null, hiddenBy: null }); enact(w, act(mara), verdict({ outcome: 'risky_fails', result: 'Mara redet mit Tom. Der Schlüssel (Keller) bleibt in seiner Tasche.', endsIn: 'Gang', effects: [{ kind: 'item_gone', name: 'Schlüssel (Keller)', qty: 1 }] })); assert.equal(keysOf(w, cellar)[0]!.ownerId, tom.id);
  assert.match(enact(w, act(mara), verdict({ result: 'Mara setzt sich. Während Tom redet, verschwindet der Schlüssel (Keller) in ihrem Ärmel.', endsIn: 'Gang', effects: [{ kind: 'takes', name: 'Schlüssel (Keller)', qty: 1 }] }))[0]!.text, /Ärmel/);
});

test('a lock that somebody smashes is broken, even where the door was open', async () => {
  const { w, cellar, people: [mara] } = world(), model = await fakeModel({ answer: () => ({ hurdle: 'nichts', force: 'none', outcome: 'easy_works', secret: false, people: [], effects: [], weight: 0, dead_now: [], endsIn: 'Raum', result: 'Mara schlägt zu, und das Schloss am Keller bricht entzwei.' }) }); setDoor(w, cellar, 'open');
  const a = act(mara, 'Ich breche das Schloss am Keller auf'); await askFor(1, model.url, async () => { enact(w, a, await judge(w, a)); }); model.close(); assert.deepEqual([cellar.locked, cellar.facts.at(-1)], [undefined, 'Die Tür ist aufgebrochen.']);
});
