import assert from 'node:assert/strict';
import { test } from 'node:test';
import { legalMoves, menu, moveId, perform } from '../src/actions.ts';
import { bodyLook, bodyOf, climate, discover, itemName, smellAt, spoiled, stageOf, takePart } from '../src/body.ts';
import { build } from '../src/build.ts';
import { Store } from '../src/db.ts';
import { exportWorld } from '../src/export.ts';
import { intervene } from '../src/god.ts';
import { type Act, enact, situation } from '../src/mind.ts';
import { Sim } from '../src/sim.ts';
import { advance, hurt, type Item, type Person, type World } from '../src/world.ts';
import { draft, verdict } from './fixture.ts';

const DAY = 1440, thinks = { thought: '' };
/** Tom is dead, Mara and Lea are there. The room is an ordinary one, the garden has earth to dig in. */
const morgue = (over: Partial<ReturnType<typeof draft>> = {}, place: Partial<ReturnType<typeof draft>['places'][number]> = {}) => {
  const d = draft(), w = build({ ...d, premise: 'Ein Haus.', setting: 'city', rules: { ...d.rules, needs: false }, places: [{ ...d.places[0]!, exits: ['Garten'], ...place }, { ...d.places[1]!, name: 'Garten', indoor: false, ground: 'earth' }], ...over }, 7), [mara, tom, lea] = w.people as [Person, Person, Person];
  hurt(w, tom, 1000, 'Sturz');
  return { w, mara, tom, lea, room: w.places[0]!, garden: w.places[1]! };
};
const act = (p: Person, minutes = 60): Act => ({ by: p.id, placeId: p.placeId, what: 'etwas', minutes });
const moves = (w: World, p: Person) => menu(legalMoves(w, p)).split(', ').map(moveId);
const knife = (w: World, p: Person) => { const i: Item = { id: 'k1', name: 'Messer', kind: 'weapon', qty: 1, ownerId: p.id, placeId: null, hiddenBy: null }; w.items.push(i); return i; };
const total = (w: World, tom: Person, part: string) => bodyOf(w, tom).left[part as 'bone'] + w.items.filter((i) => i.from === tom.id && i.part === part).reduce((a, i) => a + i.qty, 0);

test('a body changes with time and warmth, and a big jump gives the same as many small ones', () => {
  const after = (days: number, o: Parameters<typeof morgue>[1] = {}, step = days * DAY, over: Parameters<typeof morgue>[0] = {}) => { const { w, tom } = morgue(over, o); while (w.t < days * DAY - 1e-6) advance(w, w.t + step); return stageOf(w, tom); };
  assert.deepEqual([0.05, 0.5, 2, 6, 20, 60].map((d) => after(d)), ['fresh', 'stiff', 'limp', 'bloated', 'rotting', 'bones']);
  for (const d of [2, 6, 20, 60]) assert.equal(after(d, {}, 180), after(d), `${d} days in small steps`);
  assert.equal(after(60, { description: 'Ein Gefrierraum.' }), 'stiff', 'frost almost stops it'); assert.equal(after(20, { description: 'Ein Kühlraum.' }), 'limp', 'the cold holds it back');
  assert.equal(after(3, { description: 'Brütende Hitze.' }), 'bloated', 'the heat drives it on');
  assert.equal(after(200, { indoor: false, ground: 'sand' }, 200 * DAY, { setting: 'desert' }), 'dried', 'the desert dries it out');
  const { w, tom } = morgue({}, { indoor: false, ground: 'earth' }); tom.body = { ...bodyOf(w, tom), lies: 'buried' };
  advance(w, 20 * DAY); assert.equal(stageOf(w, tom), 'limp', 'under the earth it takes much longer'); advance(w, 400 * DAY); assert.equal(stageOf(w, tom), 'bones');
  assert.ok(!/\d/.test(bodyLook(w, tom)), 'no numbers in what people see');
});

test('a body can be carried to another place, but not by somebody too weak', () => {
  const { w, mara, tom, lea, room, garden } = morgue();
  perform(w, mara, { ...thinks, action: 'carry', who: 'die Leiche von Tom' });
  assert.ok(moves(w, mara).includes('go') && moves(w, mara).includes('drop')); for (const m of ['take', 'attack', 'search', 'carry']) assert.ok(!moves(w, mara).includes(m as never), m);
  const r = perform(w, mara, { ...thinks, action: 'go', place: 'Garten' });
  assert.equal(tom.placeId, garden.id); assert.ok(r.minutes >= 30 && mara.needs.fatigue > 20); assert.ok(lea.memories.some((m) => m.text.includes('trägt die Leiche von Tom weg')));
  perform(w, mara, { ...thinks, action: 'drop', item: 'die Leiche von Tom' }); perform(w, mara, { ...thinks, action: 'go', place: 'Raum' });
  assert.equal(tom.placeId, garden.id); assert.equal(tom.carriedBy, undefined); assert.equal(mara.placeId, room.id);

  const b = morgue(); b.mara.health = b.lea.health = 50;
  assert.ok(moves(b.w, b.mara).includes('carry'), 'two weak people manage together'); perform(b.w, b.mara, { ...thinks, action: 'carry', who: 'die Leiche von Tom' });
  assert.ok(!moves(b.w, b.mara).includes('go'), 'one of them alone does not'); perform(b.w, b.lea, { ...thinks, action: 'carry', who: 'die Leiche von Tom' });
  perform(b.w, b.lea, { ...thinks, action: 'go', place: 'Garten' }); assert.deepEqual([b.mara, b.tom, b.lea].map((p) => p.placeId), Array(3).fill(b.garden.id));
  const c = morgue(); c.lea.placeId = c.garden.id; c.mara.health = 40; assert.ok(!moves(c.w, c.mara).includes('carry'));
});

test('a body gives only what is on it, and only once', () => {
  const { w, mara, tom } = morgue(), take = (part: 'flesh' | 'bone' | 'skull' | 'clothes', qty: number, minutes = 240) => enact(w, act(mara, minutes), verdict({ bodies: [{ who: 'Tom', done: [], takes: [{ part, qty }] }] }));
  take('skull', 1); assert.equal(w.items.filter((i) => i.from).length, 0, 'not without a blade');
  take('clothes', 1); take('clothes', 1); assert.equal(total(w, tom, 'clothes'), 1); assert.equal(bodyOf(w, tom).left.clothes, 0);
  knife(w, mara); take('skull', 1); take('skull', 1); assert.equal(w.items.filter((i) => i.part === 'skull').reduce((a, i) => a + i.qty, 0), 1); assert.match(bodyLook(w, tom), /ohne Kopf/);
  for (let i = 0; i < 4; i++) { take('flesh', 12); take('bone', 7); assert.equal(total(w, tom, 'flesh'), 30); assert.equal(total(w, tom, 'bone'), 20); }
  assert.equal(stageOf(w, tom), 'gone'); assert.ok(w.people.includes(tom) && !moves(w, mara).includes('carry'));
  enact(w, act(mara), verdict({ effects: [{ kind: 'item_new', name: 'Knochen', qty: 3, type: 'tool' }] })); assert.equal(total(w, tom, 'bone'), 20);
});

test('what lies in the ground is gone until somebody finds it', () => {
  const { w, mara, tom, lea, room, garden } = morgue(); mara.placeId = tom.placeId = garden.id; lea.placeId = room.id;
  enact(w, act(mara, 20), verdict({ bodies: [{ who: 'Tom', done: ['buried'] }], endsIn: 'Garten' })); assert.equal(bodyOf(w, tom).lies, 'open', 'twenty minutes are not enough');
  enact(w, act(mara), verdict({ bodies: [{ who: 'Tom', done: ['buried'] }], endsIn: 'Garten' })); assert.equal(bodyOf(w, tom).lies, 'buried'); assert.equal(garden.facts.length, 1);
  lea.placeId = garden.id; assert.deepEqual(discover(w), []); assert.ok(!situation(w, lea).at(-1)!.includes('TOTE HIER')); assert.ok(!moves(w, lea).includes('carry'));
  enact(w, act(lea), verdict({ bodies: [{ who: 'Tom', done: ['found'] }], endsIn: 'Garten' }));
  assert.equal(bodyOf(w, tom).lies, 'open'); assert.equal(garden.facts.length, 0);
  lea.knows = {}; assert.equal(discover(w).length, 1); assert.equal(discover(w).length, 0); assert.ok(lea.memories.some((m) => m.text.includes('die Leiche von Tom')));
  const b = morgue({}, { indoor: true, ground: 'concrete' }); enact(b.w, act(b.mara), verdict({ bodies: [{ who: 'Tom', done: ['buried'] }] })); assert.equal(bodyOf(b.w, b.tom).lies, 'open', 'nobody digs in concrete');
});

test('hunger never drives anybody to human flesh, but they may choose it', () => {
  const { w, mara, tom, lea } = morgue({ rules: { ...draft().rules } }); lea.sleeping = true; w.items = []; knife(w, mara);
  enact(w, act(mara, 120), verdict({ bodies: [{ who: 'Tom', done: [], takes: [{ part: 'flesh', qty: 4 }] }] })); lea.sleeping = false;
  mara.needs.hunger = 99; mara.needs.fatigue = 20;
  assert.ok(moves(w, mara).includes('eat') && moves(w, mara).length > 4); assert.ok(JSON.stringify(legalMoves(w, mara)).includes('rohes Fleisch (von Tom)'));
  perform(w, mara, { ...thinks, action: 'give', item: 'rohes Fleisch (von Tom)', amount: 1, to: 'Lea' }); lea.needs.hunger = 99; lea.needs.fatigue = 20;
  assert.ok(moves(w, lea).length > 4); const all = JSON.stringify([legalMoves(w, lea), lea.memories, situation(w, lea).at(-1)]);
  assert.ok(all.includes('rohes Fleisch') && !all.includes('(von Tom)'), 'whoever was asleep cannot know whose it is');
  w.items.push({ id: 'b', name: 'Brot', kind: 'food', qty: 1, ownerId: lea.id, placeId: null, hiddenBy: null });
  assert.deepEqual(moves(w, lea), ['eat']); assert.ok(!JSON.stringify(legalMoves(w, lea)).includes('Fleisch'), 'driven to bread, never to flesh');
  const e = perform(w, lea, { ...thinks, action: 'eat', item: 'rohes Fleisch' }).events.at(-1)!; assert.match(e.text, /von Tom/); assert.ok(!lea.memories.some((m) => m.text.includes('von Tom'))); assert.ok(lea.needs.hunger < 60);
});

test('flesh goes bad unless somebody preserves it, and what is cooked from it keeps its origin', () => {
  const { w, mara, tom } = morgue(); knife(w, mara); takePart(w, tom, 'flesh', 4, mara, [mara.id]);
  enact(w, act(mara), verdict({ effects: [{ kind: 'cook', name: 'rohes Fleisch (von Tom)', how: 'smoked' }] })); takePart(w, tom, 'flesh', 1, mara, [mara.id]);
  advance(w, 3 * DAY); const [smoked, raw] = ['smoked', 'raw'].map((s) => w.items.find((i) => i.state === s)!); assert.equal(smoked!.name, 'geräuchertes Fleisch'); assert.deepEqual([spoiled(smoked!), spoiled(raw!)], [false, true]);
  perform(w, mara, { ...thinks, action: 'eat', item: 'rohes Fleisch (von Tom, verdorben)' }); advance(w, w.t + 600); assert.ok(mara.health < 95, 'and it makes people ill');
  enact(w, act(mara), verdict({ effects: [{ kind: 'item_new', name: 'Eintopf', qty: 2, type: 'food' }, { kind: 'item_gone', name: 'geräuchertes Fleisch (von Tom)', qty: 2 }] }));
  assert.equal(w.items.find((i) => i.name === 'Eintopf')!.from, tom.id);
});

test('whoever means to kill uses the weapon they carry', () => {
  const how = (would_kill: 'yes' | 'no') => { const { w, mara, lea } = morgue(); w.items.push({ ...w.items[0]!, id: 'blade', name: 'Messer', kind: 'weapon', qty: 1, placeId: null, ownerId: lea.id, hiddenBy: null }); return perform(w, lea, { ...thinks, action: 'attack', who: mara.name, would_kill, with: 'bloße Hände' }).events.find((e) => e.kind === 'fight')!.text; };
  assert.match(how('yes'), /Messer/); assert.match(how('no'), /bloßen Händen/);
});

test('bones can be taken, passed on and used as a weapon', () => {
  const { w, mara, tom, lea } = morgue(); advance(w, 60 * DAY); assert.equal(stageOf(w, tom), 'bones'); assert.equal(smellAt(w, tom.placeId), 0);
  enact(w, act(mara), verdict({ bodies: [{ who: 'Tom', done: [], takes: [{ part: 'bone', qty: 2 }] }] }));
  perform(w, mara, { ...thinks, action: 'give', item: 'Knochen (von Tom)', amount: 1, to: 'Lea' }); assert.equal(total(w, tom, 'bone'), 20);
  const bone = w.items.find((i) => i.ownerId === lea.id)!; assert.equal(bone.part, 'bone');
  mara.sleeping = true; const { health } = mara; perform(w, lea, { ...thinks, action: 'attack', who: 'Mara', with: 'Knochen (von Tom)' }); assert.ok(health - mara.health > 10, 'harder than a fist');
});

test('the dead weigh on the living, more so if they were close', () => {
  const stress = (value: number, days: number, character = 'x') => { const { w, mara, tom, lea } = morgue(); mara.character = character; if (value) mara.relations[tom.id] = { value, note: '' }; lea.placeId = w.places[1]!.id; advance(w, days * DAY); mara.needs.stress = 0; advance(w, w.t + 60); return mara.needs.stress; };
  assert.ok(stress(90, 0.2) > stress(0, 0.2)); assert.ok(stress(0, 6) > stress(0, 0.2), 'the stench makes it worse'); assert.ok(stress(0, 0.2, 'Kaltblütig.') < stress(0, 0.2)); assert.equal(stress(0, 60) > 0, true);
});

test('rewinding, branching and exporting keep every state, and coming back makes a body whole', async () => {
  const store = await Store.open(null), { w, mara, tom, lea } = morgue(), id = await store.createRun('A', w), sim = new Sim(store, id, w, 0); knife(w, mara);
  const step = (f: () => void) => sim.change(async () => { f(); return { events: [] }; }), now = () => JSON.parse(JSON.stringify(sim.world)) as World, seen: World[] = [];
  const P = (p: Person) => sim.world.people.find((x) => x.id === p.id)!;
  for (const f of [
    () => { P(lea).bound = true; P(lea).locked = P(lea).placeId; P(mara).ill = [{ from: 0, until: 900, harm: 1 }]; }, () => { advance(sim.world, 2 * DAY); },
    () => { enact(sim.world, act(P(mara), 240), verdict({ bodies: [{ who: 'Tom', done: ['opened', 'covered'], takes: [{ part: 'bone', qty: 3 }, { part: 'flesh', qty: 2 }] }], effects: [{ kind: 'trap', what: 'Ein Draht.', place: 'Garten', goes_off: 'someone_enters', minutes: 1, item: '-' }] })); },
    () => { perform(sim.world, P(mara), { ...thinks, action: 'carry', who: 'die Leiche von Tom' }); }, () => { perform(sim.world, P(mara), { ...thinks, action: 'go', place: 'Garten' }); },
  ]) { await step(f); seen[sim.step] = now(); }
  for (let n = 1; n <= sim.step; n++) assert.deepEqual(await store.stateAt(id, n), seen[n], `step ${n}`);
  const other = (await store.branch(id, 3, 'B'))!; assert.deepEqual(await store.stateAt(other, 3), seen[3]);
  let out = ''; for await (const c of exportWorld(store, id)) out += c;
  const file = JSON.parse(out) as { end: World; steps: { people: Record<string, unknown>[] }[] }; assert.deepEqual(file.end, seen[5]);
  assert.equal(file.steps[2]!.people[1]!.body, 'blass und fleckig, nicht mehr starr, riecht, zugedeckt, es fehlen Teile, aufgeschnitten'); assert.deepEqual(file.steps[0]!.people[2]!.state, ['bound', 'locked_in']);
  await intervene(sim, { type: 'revive', person: tom.id });
  assert.equal(P(tom).alive, true); assert.equal(P(tom).body, undefined); assert.ok(!sim.world.items.some((i) => i.from === tom.id)); assert.equal(P(mara).knows![tom.id], undefined);
});

test('what goes by the same name as human flesh is told apart when hunger decides', () => {
  const { w, mara, tom } = morgue({ rules: { ...draft().rules } }); mara.needs.hunger = 90; w.items = [];
  for (let n = 0; n < 12; n++) w.items.push({ id: `h${n}`, name: 'Eintopf', kind: 'food', qty: 1, ownerId: mara.id, placeId: null, hiddenBy: null, ...(n % 2 === 0 && { from: tom.id, part: 'flesh' as const, state: 'cooked' as const, age: 1, knows: [] }) });
  for (let n = 0; n < 6; n++) { mara.needs.hunger = 90; perform(w, mara, { ...thinks, action: 'eat', item: 'Eintopf' }); }
  assert.equal(w.items.filter((i) => i.from).length, 6, 'only the harmless ones are gone');
});

test('remains nobody recognises do not give away whose they are', () => {
  const { w, mara, tom, lea } = morgue(); lea.knows = {}; lea.relations[tom.id] = { value: 60, note: '' }; lea.seen = { [tom.id]: 0 }; advance(w, 25 * DAY); discover(w); knife(w, lea);
  assert.equal(lea.knows[tom.id], false);
  let prompt = situation(w, lea).at(-1)!; assert.match(prompt, /unkenntliche Leiche/); assert.match(prompt, /Tom[^\n]*nicht gesehen/);
  takePart(w, tom, 'bone', 1, lea, [lea.id]); assert.equal(itemName(w, w.items.at(-1)!, lea), 'Knochen (von einem unbekannten Toten)'); assert.equal(itemName(w, w.items.at(-1)!, mara), 'Knochen');
  perform(w, mara, { ...thinks, action: 'carry', who: 'die Leiche von Tom' }); assert.deepEqual(tom.carriedBy, [mara.id]);
  prompt = situation(w, lea).at(-1)!; assert.ok(!prompt.includes('Leiche von Tom'));
});

test('a freezer in the kitchen does not freeze the kitchen', () => {
  const rate = (description: string) => climate(w, { ...room, description }).rate, { w, room } = morgue();
  for (const d of ['Eine Küche mit Herd und Gefrierschrank.', 'Ein Kühlschrank brummt.', 'Der Raum heißt bei allen nur Salon.', 'A kitchen with a stove and a freezer.', 'There is a fridge.']) assert.equal(rate(d), 1, d);
  assert.ok(rate('Eisig kalt.') < 0.1 && rate('Ein heißer Raum.') > 1);
});

test('whoever finds a grave leaves no fresh one behind', () => {
  const { w, mara, tom, garden } = morgue(); mara.placeId = tom.placeId = garden.id;
  enact(w, act(mara), verdict({ bodies: [{ who: 'Tom', done: ['buried'] }], endsIn: 'Garten' })); assert.equal(garden.facts.length, 1); tom.body!.knows = [];
  for (let n = 0; n < 60 && tom.body!.lies === 'buried'; n++) perform(w, mara, { ...thinks, action: 'search', minutes: 90 });
  assert.equal(tom.body!.lies, 'open'); assert.equal(garden.facts.length, 0);
});
