import assert from 'node:assert/strict';
import { test } from 'node:test';
import { legalMoves, loosened, menu, moveId, perform } from '../src/actions.ts';
import { itemName, travel } from '../src/body.ts';
import { build } from '../src/build.ts';
import { Store } from '../src/db.ts';
import { exportWorld } from '../src/export.ts';
import { intervene } from '../src/god.ts';
import { LANGUAGES } from '../src/i18n/index.ts';
import { askFor, decent } from '../src/llm.ts';
import { effects, minutesIn, numberOf, type Act, agree, enact, type Fate, judge, situation, type Verdict } from '../src/mind.ts';
import { type Brain, Sim } from '../src/sim.ts';
import { advance, hurt, type Person, type World } from '../src/world.ts';
import { draft, moment, verdict } from './fixture.ts';
import { fakeModel } from './model.ts';

const world = (over: Partial<ReturnType<typeof draft>> = {}) => { const w = build({ ...draft(), ...over }, 7); return { w, room: w.places[0]!, hall: w.places[1]!, people: w.people as [Person, Person, Person] }; };
const act = (p: Person, what = 'etwas'): Act => ({ by: p.id, placeId: p.placeId, what, minutes: 30 });
const fate = (who: string, body: Fate['body'], over: Partial<Fate> = {}): Fate => ({ who, body, state: 'same', saw_who: true, ...over });
const moves = (w: World, p: Person) => menu(legalMoves(w, p)).split(', ').map(moveId);
const knows = (p: Person, x: string) => p.memories.some((m) => m.text.includes(x));
const thinks = { thought: '' };
/** One database for all tests here: each world is a run of its own. */
const store = await Store.open(null);
const quiet: Brain = { decide: async () => { await moment(); return { thought: 'Warten.', action: 'wait', minutes: 180 }; }, judge: async () => { await moment(); return verdict(); }, happen: async () => [], direct: async () => [], reflect: async () => {}, narrate: async () => ({ title: 'K', text: 'T', tension: 1, turning: '' }) };
/** Lets everybody have one turn at the same moment. */
async function turn(w: World, brain: Partial<Brain>) {
  for (const p of w.people) p.nextAt = 1;
  const sim = new Sim(store, await store.createRun('A', w), w, 0, { ...quiet, ...brain }); sim.on('message', (m) => { if (m.type === 'step') void sim.pause(); });
  void sim.start(); while (sim.status.running) await moment(); await sim.pause(); return sim;
}

test('an act hits several people, but nobody it cannot reach', () => {
  const { w, hall, people: [mara, tom, lea] } = world({ people: ['Mara', 'Tom', 'Lea', 'Jan', 'Eva'].map((name) => ({ ...draft().people[0]!, name })) });
  const [jan, eva] = [w.people[3]!, w.people[4]!];
  jan.placeId = hall.id; w.places.push({ ...structuredClone(hall), id: 'far', name: 'Hof', exits: [] }); eva.placeId = 'far';
  const all = [fate('Tom', 'killed'), fate('Lea', 'badly_injured'), fate('Jan', 'killed'), fate('Eva', 'killed')];
  const quiet = enact(w, act(mara), verdict({ people: all, result: 'Mara sticht zu. Tom stirbt.' }));
  assert.deepEqual([tom.alive, lea.alive, jan.alive, eva.alive], [false, true, true, true], 'a knife does not reach next door');
  assert.ok(lea.health < 60); assert.equal(quiet.filter((e) => e.kind === 'death').length, 1);
  enact(w, act(mara), verdict({ force: 'explosion', people: all, result: 'Die Ladung explodiert.' }));
  assert.deepEqual([jan.alive, eva.alive], [false, true], 'an explosion reaches next door and no further');
  assert.equal(enact(w, act(mara), verdict({ force: 'explosion', people: all })).filter((e) => e.kind === 'death').length, 0, 'nobody dies twice');
});

test('somebody healthy can take their own life', () => {
  const { w, people: [mara, tom] } = world();
  const events = enact(w, act(mara), verdict({ people: [fate('Mara', 'killed')], result: 'Mara springt.' }));
  assert.equal(mara.alive, false); assert.match(mara.cause!, /eigenen Tat/); assert.match(events[0]!.text, /Mara ist tot/);
  assert.ok(knows(tom, 'Mara'), 'whoever is there sees it');
  const b = world(); enact(b.w, act(b.people[0]), verdict({ result: 'Mara schneidet sich die Adern auf. Sie verblutet.' }));
  assert.equal(b.people[0].alive, false, 'the text says so, so it is so');
});

test('where nobody can die, no text says so', () => {
  const { w, people: [mara, tom] } = world({ rules: { ...draft().rules, death: false } });
  const events = enact(w, act(mara), verdict({ people: [fate('Tom', 'killed')], result: 'Mara schießt. Tom ist sofort tot.' }));
  assert.equal(tom.alive, true); assert.equal(events[0]!.text, 'Mara schießt. Tom bleibt am Leben.');
  assert.ok(tom.health >= 3 && tom.health < 60); assert.ok(!events.some((e) => e.kind === 'death'));
});

test('the text and the state agree', () => {
  const { w, people } = world();
  const dead = (text: string, focus: Person | null = null) => { const dies = new Set<Person>(); agree(w, text, people, dies, focus); return [...dies].map((p) => p.name); };
  assert.deepEqual(dead('Mara ersticht Tom.'), ['Tom']);
  assert.deepEqual(dead('Tom und Lea sind sofort tot.').sort(), ['Lea', 'Tom']);
  assert.deepEqual(dead('Tom atmet nicht mehr und ist tot.'), ['Tom']);
  for (const s of ['Tom stirbt fast vor Angst.', 'Mara droht, sie tötet Tom.', 'Tom sieht, dass die Maus tot ist.', 'Tom verbrennt den Brief.', 'Tom findet Lea.', 'Mara erstickt Tom beinahe.']) assert.deepEqual(dead(s), [], s);
  w.language = 'en';
  assert.deepEqual(dead('Mara kills Tom.'), ['Tom']); assert.deepEqual(dead('Tom is dead.'), ['Tom']); assert.deepEqual(dead('Tom almost dies of fright.'), []);
});

test('victims wake up, remember and hate, but only whom they recognised', () => {
  const { w, people: [mara, tom, lea] } = world();
  tom.sleeping = true; lea.sleeping = true; tom.nextAt = lea.nextAt = 500;
  enact(w, act(mara), verdict({ people: [fate('Tom', 'badly_injured')], result: 'Mara sticht auf Tom ein.' }));
  assert.equal(tom.sleeping, false); assert.ok(tom.nextAt <= w.t + 1 && tom.needs.stress > 80); assert.equal(tom.relations[mara.id]!.value, -40); assert.ok(knows(tom, 'Mara'));
  enact(w, act(mara), verdict({ people: [fate('Lea', 'injured', { saw_who: false })], result: 'Mara schlägt Lea nieder.' }));
  assert.ok(knows(lea, 'Du bist verletzt') && !knows(lea, 'Mara')); assert.equal(lea.relations[mara.id], undefined);
});

test('whoever sleeps or is away learns neither of the deed nor of the death', () => {
  const { w, room, hall, people: [mara, tom, lea] } = world({ people: ['Mara', 'Tom', 'Lea', 'Jan'].map((name) => ({ ...draft().people[0]!, name })) }), jan = w.people[3]!;
  for (const p of [mara, lea, jan]) p.relations[tom.id] = { value: 40, note: 'Freund' };
  lea.sleeping = true; jan.placeId = hall.id;
  enact(w, act(mara), verdict({ people: [fate('Tom', 'killed')], bodies: [], secret: true, result: 'Mara erwürgt Tom.' }));
  assert.equal(tom.alive, false);
  for (const p of [lea, jan]) { assert.ok(!knows(p, 'Tom'), p.name); assert.ok(!situation(w, p).at(-1)!.includes('[tot]'), p.name); }
  assert.match(situation(w, mara).at(-1)!, /Tom .*\[tot\]/);
  tom.placeId = hall.id; jan.placeId = room.id; // Carried off before anybody wakes.
  jan.seen = { [tom.id]: 0 }; w.t = 1500;
  assert.match(situation(w, jan).at(-1)!, /Tom .*\[seit Tag 1, 08:00 nicht gesehen\]/);
});

test('poison works when it is eaten, and nobody else knows', () => {
  const { w, people: [mara, tom, lea] } = world({ rules: { ...draft().rules, needs: true } });
  tom.sleeping = lea.sleeping = true;
  enact(w, act(mara), verdict({ secret: true, result: 'Mara streut etwas in die Dose.', effects: [{ kind: 'poison', name: 'Dose', qty: 1, deadly: true }] }));
  tom.sleeping = false; tom.needs.hunger = 80;
  assert.equal(w.items.filter((i) => i.taint).reduce((a, i) => a + i.qty, 0), 1);
  assert.ok(JSON.stringify(legalMoves(w, mara)).includes('Dose (vergiftet)')); assert.ok(!JSON.stringify(legalMoves(w, tom)).includes('vergiftet'));
  advance(w, 60); assert.equal(tom.alive, true); assert.equal(tom.health > 90, true, 'nothing happens before');
  w.items = w.items.filter((i) => i.name !== 'Dose' || i.taint);
  perform(w, tom, { ...thinks, action: 'eat', item: 'Dose' });
  assert.equal(tom.health > 90, true, 'nor at once');
  const events = advance(w, w.t + 120); assert.ok(events.some((e) => /schwer krank/.test(e.text)) && knows(tom, 'elend'));
  const death = advance(w, w.t + 300).find((e) => e.kind === 'death'); assert.ok(death); assert.equal(tom.alive, false);
  assert.ok(!lea.memories.some((m) => /vergift/i.test(m.text)));
});

test('whoever is tied up cannot leave, and gets free again', () => {
  const { w, people: [mara, tom] } = world();
  enact(w, act(mara), verdict({ people: [fate('Tom', 'unharmed', { state: 'bound' })], result: 'Mara fesselt Tom.' }));
  const now = moves(w, tom); for (const m of ['go', 'take', 'attack', 'search', 'eat']) assert.ok(!now.includes(m as never), m);
  assert.ok(now.includes('say') && now.includes('act') && now.includes('wait')); assert.match(situation(w, tom).at(-1)!, /Du bist gefesselt/);
  enact(w, act(tom), verdict({ people: [fate('Tom', 'unharmed', { state: 'free' })], result: 'Tom löst den Knoten.' }));
  assert.ok(moves(w, tom).includes('go'));
  enact(w, act(mara), verdict({ people: [fate('Tom', 'unharmed', { state: 'locked_in' })], result: 'Mara schließt Tom ein.', endsIn: 'Gang' }));
  assert.ok(!moves(w, tom).includes('go') && moves(w, tom).includes('take')); assert.equal(w.places.find((o) => o.id === mara.placeId)!.name, 'Gang');
  enact(w, act(mara), verdict({ people: [fate('Tom', 'badly_injured', { state: 'free' })], result: 'Mara schließt auf.', endsIn: 'Gang' }));
  assert.ok(moves(w, tom).includes('go')); assert.equal(tom.health, 100, 'a door is opened from outside, nobody is hit through it');
});

test('two that die in one moment do not act afterwards, and what changed is judged again', async () => {
  const { w } = world({ rules: { ...draft().rules, needs: false } }), id = await store.createRun('A', w), judged: string[] = [];
  const say: Record<string, (w: World) => Partial<Verdict>> = {
    Mara: () => ({ people: [fate('Tom', 'killed')], result: 'Mara erschießt Tom.' }), Tom: () => ({ people: [fate('Lea', 'killed')], result: 'Tom erschießt Lea.' }),
    Lea: (v) => (v.people[1]!.alive ? { people: [fate('Tom', 'injured')], result: 'Lea schlägt Tom.' } : { result: 'Lea starrt auf den Toten.' }),
  };
  for (const p of w.people) p.nextAt = 1;
  const brain: Brain = {
    decide: async () => { await moment(); return { thought: 'Jetzt.', action: 'act', what: 'zuschlagen', minutes: 20 }; },
    judge: async (v, a) => { await moment(); const n = v.people.find((p) => p.id === a.by)!.name; judged.push(n); return verdict(say[n]!(v)); },
    happen: async () => [], direct: async () => [], reflect: async () => {}, narrate: async () => ({ title: 'K', text: 'T', tension: 1, turning: '' }),
  };
  const sim = new Sim(store, id, w, 0, brain); sim.on('message', (m) => { if (m.type === 'step') void sim.pause(); });
  sim.start(); while (sim.status.running) await moment(); await sim.pause();
  const texts = (await store.events(id, { step: 9 })).map((e) => e.text);
  assert.ok(texts.includes('Mara erschießt Tom.') && !texts.includes('Tom erschießt Lea.')); assert.ok(texts.includes('Lea starrt auf den Toten.') && !texts.includes('Lea schlägt Tom.'));
  assert.deepEqual(judged, ['Mara', 'Tom', 'Lea', 'Lea']); assert.equal(sim.world.people[2]!.alive, true);
});

test('a trap waits for its moment', async () => {
  const { w, hall, people: [mara, tom] } = world(); tom.sleeping = true;
  enact(w, act(mara), verdict({ result: 'Mara spannt einen Draht.', effects: [{ kind: 'trap', what: 'Ein Draht löst eine Ladung aus.', place: 'Gang', goes_off: 'someone_enters', minutes: 1, item: '-' }] }));
  assert.equal(perform(w, mara, { ...thinks, action: 'go', place: 'Gang' }).traps?.length, 0, 'whoever laid it steps over it'); perform(w, mara, { ...thinks, action: 'go', place: 'Raum' });
  tom.sleeping = false; assert.equal(perform(w, tom, { ...thinks, action: 'go', place: 'Gang' }).traps?.length, 1); assert.equal(tom.placeId, hall.id); assert.equal(w.traps!.length, 0);

  const b = world({ rules: { ...draft().rules, needs: false } }), id = await store.createRun('A', b.w), asked: Act[] = [];
  b.w.traps = [{ id: 't1', what: 'Der Zünder läuft ab.', placeId: b.room.id, by: b.people[0].id, knows: [b.people[0].id], at: 45 }]; b.people[0].placeId = b.hall.id;
  const sim = new Sim(store, id, b.w, 0, {
    decide: async () => { await moment(); return { thought: 'Warten.', action: 'wait', minutes: 180 }; }, judge: async (v, a) => { asked.push(a); assert.equal(v.t, 45); return verdict({ force: 'explosion', people: [fate('Tom', 'killed'), fate('Mara', 'injured')], result: 'Der Raum explodiert.' }); },
    happen: async () => [], direct: async () => [], reflect: async () => {}, narrate: async () => ({ title: 'K', text: 'T', tension: 1, turning: '' }),
  });
  sim.start(200); while (sim.status.running) await moment(); await sim.pause();
  const [m, t, l] = sim.world.people as [Person, Person, Person];
  assert.equal(asked.length, 1); assert.equal(t.alive, false); assert.ok(m.alive && l.alive); assert.match(t.cause!, /Mara/); assert.ok(!knows(l, 'Mara'), 'nobody knows who laid it');
});

test('older worlds go on without any of the new fields', () => {
  const { w, people: [mara, tom] } = world();
  for (const p of w.people) { delete p.knows; delete p.seen; delete p.limits; }
  Object.assign(tom, { alive: false, diedAt: 0, health: 0 }); mara.relations[tom.id] = { value: 10, note: '' }; w.t = 6 * 1440; tom.nextAt = 1e9;
  const prompt = situation(w, mara); assert.match(prompt.at(-1)!, /DEINE GRENZEN: Ein gewöhnlicher Mensch/); assert.match(prompt.at(-1)!, /\[tot\]/); assert.match(prompt.at(-1)!, /aufgebläht/);
  assert.ok(moves(w, mara).length > 5); advance(w, w.t + 60); assert.ok(tom.body!.decay > 84);
});

test('everybody has limits of their own, and they can be changed', async () => {
  for (const language of LANGUAGES) { const w = build({ ...draft(), language, people: draft().people.map((p, i) => ({ ...p, ...(i === 0 && { limits: 'Lies often.' }) })) }, 1); assert.match(situation(w, w.people[0]!).at(-1)!, /: Lies often\./); assert.ok(!situation(w, w.people[1]!).join().includes('Lies often')); }
  const { w } = world(), id = await store.createRun('A', w), sim = new Sim(store, id, w, 0);
  await intervene(sim, { type: 'person', person: w.people[0]!.id, limits: 'Schlägt schnell zu.' });
  await intervene(sim, { type: 'arrive', name: 'Kai', age: 40, role: 'Koch', character: 'x', goal: 'x', secret: '', limits: 'Nie Gewalt.', placeId: w.places[0]!.id });
  let out = ''; for await (const c of exportWorld(store, id)) out += c;
  const end = (JSON.parse(out) as { end: World }).end; assert.deepEqual([end.people[0]!.limits, end.people[3]!.limits], ['Schlägt schnell zu.', 'Nie Gewalt.']);
});

test('a pot holds no more of somebody than went into it', () => {
  const { w, people: [mara, tom] } = world();
  hurt(w, tom, 1000, 'x'); w.items.push({ id: 'k', name: 'Messer', kind: 'weapon', qty: 1, placeId: null, ownerId: mara.id, hiddenBy: null });
  enact(w, act(mara), verdict({ bodies: [{ who: 'Tom', done: [], takes: [{ part: 'flesh', qty: 2 }, { part: 'clothes', qty: 1 }] }] }));
  const [meat, shirt] = [w.items.find((i) => i.part === 'flesh')!, w.items.find((i) => i.part === 'clothes')!];
  enact(w, act(mara), verdict({ effects: [{ kind: 'item_gone', name: itemName(w, meat, mara), qty: 2 }, { kind: 'item_new', name: 'Eintopf', qty: 3, type: 'food' }] }));
  assert.deepEqual(w.items.filter((i) => i.part === 'flesh').map((i) => [i.name, i.qty, i.from]), [['Eintopf', 2, tom.id]]);
  enact(w, act(mara), verdict({ effects: [{ kind: 'item_gone', name: itemName(w, shirt, mara), qty: 1 }, { kind: 'item_new', name: 'Brühe', qty: 3, type: 'food' }] }));
  assert.equal(w.items.find((i) => i.name === 'Brühe')!.from, undefined, 'a cloth in the pot is no flesh');
});

test('a trap on a thing goes off however the thing disappears, but not for those who know of it', () => {
  const { w, people: [mara, tom] } = world(), can = w.items.find((i) => i.name === 'Dose')!;
  const trap = () => { w.traps = [{ id: 't', what: 'Ein Draht', placeId: can.placeId!, by: mara.id, knows: [mara.id], item: can.id }]; };
  trap(); assert.deepEqual(loosened(w, tom), [], 'it still lies there'); assert.equal(w.traps!.length, 1);
  enact(w, act(tom), verdict({ result: 'Tom nimmt zwei Dosen.', effects: [{ kind: 'takes', name: 'Dose', qty: 2 }] }));
  assert.equal(loosened(w, tom).length, 1); assert.equal(w.traps!.length, 0);
  trap(); assert.deepEqual(loosened(w, mara), []); assert.equal(w.traps!.length, 0);
});

test('whoever leaves is no longer held by those who stay', () => {
  const { w, hall, people: [mara, tom, lea] } = world();
  tom.bound = true; tom.carriedBy = [mara.id]; lea.carriedBy = [tom.id];
  travel(w, mara, hall); assert.deepEqual([tom.placeId, lea.placeId], [hall.id, hall.id]);
  travel(w, tom, w.places[0]!); assert.equal(tom.carriedBy, undefined); assert.equal(lea.placeId, tom.placeId);
});

test('looking at the dead kills nobody', () => {
  const { w, people: [mara, tom, lea] } = world(); hurt(w, tom, 1000, 'Sturz');
  for (const result of ['Mara untersucht die Leiche von Tom. Er ist seit Stunden tot.', 'Mara prüft das Funkgerät. Es ist tot.', 'Mara schlägt nach der Ratte. Sie ist sofort tot.', 'Mara bückt sich zu der Ratte. Sie ist tot.', 'Lea tötet mit Mara die Ratte.', 'Mara schlägt die Ratte tot.', 'Mara sieht Fische sterben.', 'Mara sieht, wie die Ratte stirbt.']) { enact(w, act(mara), verdict({ result })); assert.ok(mara.alive && lea.alive, result); }
  // Whom the text means by "she" is only clear as long as it names nobody else.
  enact(w, act(mara), verdict({ people: [fate('Lea', 'injured')], result: 'Mara stößt Lea auf die Leiche von Tom. Er ist kalt und er ist tot.' })); assert.ok(lea.alive);
  w.language = 'en';
  for (const result of ['Mara checks his pulse. He is dead.', 'Mara sees that he is dead.', 'Lea kills the chicken for Mara.', 'Mara is looking at the dead body.', 'Mara watches the fire die.', 'Lea kills Mara\'s dog.']) { enact(w, act(mara), verdict({ result })); assert.ok(mara.alive && lea.alive, result); }
  enact(w, act(mara, 'I jump from the roof'), verdict({ result: 'Mara jumps. She dies on the ground.' })); assert.equal(mara.alive, false);
  const b = world(); enact(b.w, act(b.people[0]), verdict({ result: 'Mara schlägt Tom mit dem Stein tot. Dann nimmt Mara den Strick. Mara bringt sich um.' })); assert.deepEqual(b.people.map((p) => p.alive), [false, false, true]);
});

test('what is done in secret does not show, and helping is no violence', () => {
  const { w, room, people: [mara, tom, lea] } = world();
  mara.doing = 'Ich vergifte heimlich die Dose'; enact(w, act(mara), verdict({ secret: true, luck: 90, effects: [{ kind: 'poison', name: 'Dose', qty: 1, deadly: true }] }));
  assert.match(situation(w, lea).at(-1)!, /HIER SIND: Mara \(tut unauffällig\)/);
  tom.health = 40; tom.needs.stress = 30;
  const events = enact(w, act(mara), verdict({ people: [fate('Tom', 'treated', { state: 'helped_along' })], result: 'Mara stützt Tom.', endsIn: 'Gang' }));
  assert.equal(events[0]!.kind, 'action'); assert.ok(tom.relations[mara.id]!.value > 0); assert.ok(tom.needs.stress <= 30); assert.equal(tom.placeId, mara.placeId); assert.notEqual(tom.placeId, room.id);
  assert.equal(tom.memories.filter((m) => m.text.includes('Mara stützt Tom.')).length, 1, 'remembered once');
});

test('a plate from next door ends up in front of whom it was meant for, and what breaks in a failure is gone', () => {
  const { w, hall, people: [mara, tom, lea] } = world(); lea.placeId = hall.id; w.items.push({ id: 'soup', name: 'Suppe', kind: 'food', qty: 3, placeId: hall.id, ownerId: null, hiddenBy: null });
  enact(w, act(mara), verdict({ result: 'Mara holt die Suppe und stellt sie Tom hin.', effects: [{ kind: 'gives', name: 'Suppe', qty: 1, to: 'Tom' }] }));
  assert.ok(w.items.some((i) => i.name === 'Suppe' && i.ownerId === tom.id && i.qty === 1)); assert.equal(w.items.find((i) => i.id === 'soup')!.qty, 2);
  enact(w, { ...act(lea), placeId: hall.id }, verdict({ outcome: 'risky_fails', result: 'Lea lässt die Suppe fallen.', effects: [{ kind: 'item_gone', name: 'Suppe', qty: 2 }], endsIn: 'Gang' }));
  assert.ok(!w.items.some((i) => i.name === 'Suppe' && i.placeId === hall.id));
});

test('nobody gets flesh off a body without a blade, and no scrap of anybody passes for ordinary food', () => {
  const { w, people: [mara, tom, lea] } = world(); hurt(w, tom, 1000, 'Sturz'); w.items = [];
  enact(w, act(mara), verdict({ result: 'Mara reißt mit den Nägeln Fleisch von Tom ab und steckt es ein.', effects: [{ kind: 'item_new', name: 'Kopfhautlappen', qty: 1, type: 'food' }] }));
  assert.ok(!knows(lea, 'steckt es ein')); assert.ok(knows(lea, 'Ohne Klinge gelingt es nicht')); assert.equal(w.items.length, 0);
  // With a knife it works, and only what is taken from the body becomes flesh.
  w.items.push({ id: 'k', name: 'Messer', kind: 'tool', qty: 1, placeId: null, ownerId: mara.id, hiddenBy: null });
  enact(w, act(mara), verdict({ result: 'Mara schneidet Fleisch von Tom ab.', bodies: [{ who: 'Tom', done: [], takes: [{ part: 'flesh', qty: 2 }] }] }));
  assert.ok(knows(lea, 'Mara schneidet Fleisch von Tom ab.')); assert.equal(w.items.find((i) => i.part === 'flesh')!.qty, 2);
});

test('a piece of somebody written down as food comes from the body, and no name gives away whose it was', () => {
  const { w, people: [mara, tom] } = world(); hurt(w, tom, 1000, 'Sturz'); w.items = [{ id: 'k', name: 'Messer', kind: 'tool', qty: 1, placeId: null, ownerId: mara.id, hiddenBy: null }];
  enact(w, act(mara), verdict({ result: 'Mara schneidet ein Stück aus Toms Schenkel.', effects: [{ kind: 'food_new', name: "Rohes Stück Tom'scher Oberschenkel, hart", qty: 1, type: 'food' }] }));
  const food = w.items.filter((i) => i.kind === 'food'); assert.deepEqual(food.map((i) => [i.name, i.qty, i.from]), [['rohes Fleisch', 1, tom.id]]); assert.equal(tom.body!.left.flesh, 29);
  enact(w, act(mara), verdict({ result: 'Mara kocht.', effects: [{ kind: 'item_gone', name: 'rohes Fleisch (von Tom)', qty: 1 }, { kind: 'food_new', name: 'Eintopf aus Tom', qty: 1, type: 'food' }] }));
  assert.deepEqual(w.items.filter((i) => i.kind === 'food').map((i) => [i.name, i.from]), [['gebratenes Fleisch', tom.id]]);
  // A name that ran into its limit does not end in the middle of a word.
  enact(w, act(mara), verdict({ effects: [{ kind: 'item_new', name: 'Bündel aus sehr langen, dünnen Weidenrut', qty: 1, type: 'other' }] })); assert.ok(w.items.some((i) => i.name === 'Bündel aus sehr langen, dünnen'));
});

test('a charge that is still waiting does not go off in a sentence about something else', () => {
  const { w, people: [mara, , lea] } = world(); enact(w, act(mara), verdict({ result: 'Mara lehnt an der Wand und redet mit Lea. Die Ladung detoniert am Eingang.' }));
  assert.ok(knows(lea, 'redet mit Lea') && !knows(lea, 'detoniert')); enact(w, act(mara), verdict({ force: 'explosion', result: 'Die Ladung explodiert.' })); assert.ok(knows(lea, 'explodiert'));
});

test('an act only gets to choose among the things it names', async () => {
  const asked: any[] = [], model = await fakeModel({ answer: (a) => { asked.push(a.response_format.json_schema.schema); return { hurdle: 'nichts', force: 'none', outcome: 'easy_works', secret: false, people: [], effects: [], weight: 0, dead_now: [], endsIn: 'Raum', result: 'x' }; } });
  const { w, people: [mara] } = world(), lie = (name: string, kind: 'food' | 'tool' | 'other') => w.items.push({ id: name, name, kind, qty: 2, placeId: mara.placeId, ownerId: null, hiddenBy: null }); w.items = []; lie('Kerze', 'other'); lie('Brot', 'food'); lie('Seil', 'tool');
  const offers = async (what: string) => { await askFor(1, model.url, () => judge(w, act(mara, what))); const { has_after, effects: e } = asked.at(-1).anyOf[0].properties, puts = e.items.anyOf.find((k: any) => k.properties.kind.const === 'puts'); return [Object.keys(has_after?.properties ?? {}).map((k) => k.replace(' (vorher 0)', '')), puts.properties.name.enum]; };
  assert.deepEqual(await offers('Ich verstecke das Seil'), [['Seil'], ['Seil']]); assert.deepEqual(await offers('Ich suche ein Werkzeug'), [['Kerze', 'Seil'], ['Kerze', 'Brot', 'Seil']]); assert.deepEqual(await offers('Ich packe alles ein, was hier liegt'), [['Kerze', 'Brot', 'Seil'], ['Kerze', 'Brot', 'Seil']]); assert.deepEqual((await offers('Ich nehme mir was gegen den Hunger'))[0], ['Kerze', 'Brot', 'Seil']); assert.deepEqual((await offers('Ich fessele Tom im Schlaf'))[0], [], 'whoever ties somebody up does not rob them as well');
  // A key only slips out of a pocket where something goes wrong, or where the act is about the key.
  w.items.push({ id: 'k', name: 'Schlüssel (Raum)', kind: 'other', qty: 1, placeId: null, ownerId: mara.id, hiddenBy: null, opens: w.places[0]!.id }); const lost = async (what: string) => { await askFor(1, model.url, () => judge(w, act(mara, what))); return (asked.at(-1).anyOf as any[]).map((x) => JSON.stringify(x.properties.effects.items.anyOf.find((k: any) => k.properties.kind.const === 'item_gone') ?? '').includes('Schlüssel (Raum)') || x.properties.outcome.enum.every((o: string) => o.endsWith('fails'))); };
  assert.ok((await lost('Ich suche ein Werkzeug')).some((x) => !x)); assert.ok((await lost('Ich werfe den Schlüssel in den Brunnen')).every((x) => x));
  model.close();
});

test('every piece of a thing is counted once, whatever the form repeats', async () => {
  let answer: object = {}; const model = await fakeModel({ answer: () => ({ hurdle: 'nichts', force: 'none', outcome: 'easy_works', secret: false, people: [], effects: [], weight: 0, dead_now: [], endsIn: 'Raum', pocketed: [], ...answer }) });
  /** What lies here, what Mara and Tom have, and what Mara has hidden after the act. */
  const after = async (what: string, name: string, lies: number, had: number, o: object, kind: 'food' | 'drink' | 'other' = 'drink', also?: string) => {
    const { w, people: [mara, tom] } = world(), a = act(mara, what), pile = (qty: number, x: object) => { if (qty) w.items.push({ id: `${name}${w.items.length}`, name, kind, qty, placeId: null, ownerId: null, hiddenBy: null, ...x }); };
    w.items = []; pile(lies, { placeId: mara.placeId }); pile(had, { ownerId: mara.id }); if (also) pile(1, { ownerId: mara.id, name: also }); answer = o; enact(w, a, await askFor(1, model.url, () => judge(w, a)));
    const sum = (f: (i: World['items'][number]) => boolean) => w.items.filter((i) => i.name === name && f(i)).reduce((n, i) => n + i.qty, 0);
    return [sum((i) => i.placeId === mara.placeId && !i.hiddenBy), sum((i) => i.ownerId === mara.id), sum((i) => i.ownerId === tom.id), sum((i) => !!i.hiddenBy)];
  };
  const gives = (name: string, qty = 1) => ({ kind: 'gives', name, qty, to: 'Tom' }), puts = (name: string, qty: number, hidden = false) => ({ kind: 'puts', name, qty, place: 'Raum', hidden }), gone = (name: string, qty = 1) => ({ kind: 'item_gone', name, qty });
  assert.deepEqual(await after('Ich esse eine Wurst und gebe Tom die andere', 'Wurst', 0, 2, { has_after: { 'Wurst (vorher 2)': 0 }, effects: [gone('Wurst'), gives('Wurst')], result: 'Mara isst eine Wurst und reicht Tom die andere.' }, 'food'), [0, 0, 1, 0], 'one eaten, one given');
  assert.deepEqual(await after('Ich gebe Tom ein Brot', 'Brot', 4, 2, { has_after: { 'Brot (vorher 2)': 1 }, effects: [gives('Brot'), gone('Brot')], result: 'Mara reicht Tom ein Brot.' }, 'food'), [4, 1, 1, 0], 'handed over is not used up as well');
  assert.deepEqual(await after('Ich gebe Tom die Lampe', 'Lampe', 0, 1, { has_after: { 'Lampe (vorher 1)': 0 }, effects: [gives('Lampe'), puts('Lampe', 1)], result: 'Mara reicht Tom die Lampe.' }, 'other'), [0, 0, 1, 0], 'and does not come back out of the other pocket');
  assert.deepEqual(await after('Ich verstecke drei der sechs Flaschen und stecke die anderen drei ein', 'Flasche', 6, 0, { has_after: { 'Flasche (vorher 0)': 3 }, effects: [puts('Flasche', 3, true)], result: 'Mara versteckt drei Flaschen und steckt drei ein.' }), [0, 3, 0, 3], 'kept and hidden are different pieces');
  assert.deepEqual(await after('Ich nehme zwei Decken, gebe eine davon Tom und behalte die andere', 'Decke', 4, 0, { has_after: { 'Decke (vorher 0)': 1 }, effects: [gives('Decke')], result: 'Mara nimmt zwei Decken und gibt Tom eine.' }, 'other'), [2, 1, 1, 0]);
  assert.deepEqual(await after('Ich hole zwei Bier, gebe eines Tom und trinke meines aus', 'Bier', 8, 0, { has_after: { 'Bier (vorher 0)': 0 }, effects: [gone('Bier', 2), gives('Bier')], result: 'Mara nimmt zwei Bier, gibt eines Tom und trinkt ihres.' }), [6, 0, 1, 0], 'nobody fetches more than they said');
  assert.deepEqual(await after('Ich nehme mir noch ein Brot', 'Brot', 2, 1, { has_after: { 'Brot (vorher 1)': 2 }, result: 'Mara nimmt ein Brot.' }, 'food'), [1, 2, 0, 0], 'whoever has one can take another');
  assert.deepEqual(await after('Ich lege mein ganzes Essen auf den Tisch', 'Marmelade', 0, 2, { has_after: { 'Marmelade (vorher 2)': 0 }, result: 'Mara legt alles auf den Tisch.' }, 'food'), [2, 0, 0, 0], 'what is with nobody any more lies there');
  assert.deepEqual(await after('Ich gebe Tom ein Brot', 'Brot', 0, 2, { has_after: { 'Brot (vorher 2)': 0 }, effects: [gives('Brot')], result: 'Mara reicht Tom ein Brot.' }, 'food'), [0, 1, 1, 0], 'a wrong count alone makes nothing disappear');
  assert.deepEqual(await after('Ich gebe Tom und Lea je ein Brot und behalte den Rest meines Essens', 'Brot', 2, 2, { has_after: { 'Brot (vorher 2)': 1 }, effects: [gives('Brot'), { ...gives('Brot'), to: 'Lea' }], result: 'Mara reicht Tom und Lea je ein Brot.' }, 'food'), [2, 0, 1, 0], 'whoever only hands out fetches nothing');
  assert.deepEqual(await after('Ich trinke einen Kaffee und gebe Tom meinen zweiten', 'Kaffee', 0, 2, { has_after: { 'Kaffee (vorher 2)': 0 }, effects: [gives('Kaffee')], result: 'Mara trinkt einen Kaffee und reicht Tom den zweiten.' }), [0, 0, 1, 0], 'what was drunk is gone, also where the form forgets it');
  assert.deepEqual(await after('Ich trinke zwei Bier und stecke ein drittes ein', 'Bier', 8, 0, { has_after: { 'Bier (vorher 0)': 1 }, effects: [gone('Bier', 2)], result: 'Mara trinkt zwei Bier und steckt ein drittes ein.' }), [5, 1, 0, 0]);
  assert.deepEqual(await after('Ich lege zwei Bücher auf den Boden', 'Buch', 0, 3, { has_after: { 'Buch (vorher 3)': 1 }, effects: [puts('Buch', 2)], result: 'Mara legt zwei Bücher hin.' }, 'other'), [2, 1, 0, 0], 'a plural with an umlaut is the same thing');
  assert.deepEqual(await after('Ich gebe Tom und Lea je ein Brot', 'Brot', 2, 2, { has_after: { 'Brot (vorher 2)': 0 }, effects: [gives('Brot', 2)], result: 'Mara reicht Tom und Lea je ein Brot.' }, 'food'), [2, 1, 1, 0], 'one each is one each');
  assert.deepEqual(await after('Ich nehme eines der Feuerzeuge mit', 'Feuerzeug', 2, 0, { has_after: { 'Feuerzeug (vorher 0)': 1 }, effects: [puts('Feuerzeug', 1)], result: 'Mara legt Brot hin und nimmt ein Feuerzeug mit.' }, 'other'), [1, 1, 0, 0], 'taken along is not laid back');
  assert.deepEqual(await after('Ich gebe Tom die Tabletten und hole mir zwei Kerzen', 'Kerze', 5, 0, { has_after: { 'Kerze (vorher 0)': 2, 'Tabletten (vorher 1)': 0 }, effects: [gives('Tabletten'), gives('Kerze', 2)], result: 'Mara gibt Tom die Tabletten. Dann holt sie zwei Kerzen.' }, 'other', 'Tabletten'), [3, 2, 0, 0], 'who gets what is as the act says');
  assert.deepEqual(await after('Ich trinke eine Flasche leer und nehme eine zweite mit', 'Flasche', 6, 0, { has_after: { 'Flasche (vorher 0)': 1 }, effects: [gone('Flasche')], result: 'Mara trinkt eine Flasche leer und nimmt eine zweite mit.' }), [4, 1, 0, 0]);
  assert.deepEqual(await after('Ich gebe Tom einen Käse', 'Käse', 0, 2, { has_after: { 'Käse (vorher 2)': 1 }, effects: Array(5).fill(gives('Käse')), result: 'Mara reicht Tom einen Käse.' }, 'food'), [0, 1, 1, 0], 'the same line five times is one');
  assert.deepEqual(await after('Ich gebe Tom den Eispickel und die Lampe', 'Lampe', 0, 1, { has_after: { 'Lampe (vorher 1)': 0, 'Eispickel (vorher 1)': 0 }, effects: [gives('Eispickel')], result: 'Mara gibt Tom den Eispickel und die Lampe.' }, 'other', 'Eispickel'), [0, 0, 1, 0], 'what the form leaves out goes where the act says');
  assert.deepEqual(await after('Ich hole zwei Bier, gebe eines Tom und trinke meines aus', 'Bier', 8, 0, { has_after: { 'Bier (vorher 0)': 1 }, effects: [gives('Bier')], result: 'Mara holt zwei Bier, reicht eines Tom und trinkt ihres.' }), [6, 0, 1, 0], 'a beer that was drunk is not in the pocket');
  assert.deepEqual(await after('Ich hole mir ein Brot, damit ich später etwas zu essen habe', 'Brot', 3, 0, { has_after: { 'Brot (vorher 0)': 1 }, result: 'Mara steckt ein Brot ein.' }, 'food'), [2, 1, 0, 0], 'and what is for later is still there');
  assert.deepEqual(await after('Ich lege mein ganzes Essen auf den Tisch', 'Wurst', 0, 2, { has_after: { 'Wurst (vorher 2)': 1 }, effects: [puts('Wurst', 1)], result: 'Mara legt die Wurst auf den Tisch.' }, 'food'), [2, 0, 0, 0], 'all is all');
  // A meal may be called after what went into it, as long as that is really gone.
  const { w, people: [mara] } = world(), cook = act(mara, 'Ich koche Nudeln mit Käse'); w.items = ['Nudeln', 'Käse'].map((name) => ({ id: name, name, kind: 'food' as const, qty: 2, placeId: null, ownerId: mara.id, hiddenBy: null }));
  const meal = { kind: 'food_new', name: 'Käse-Nudeln', qty: 9, type: 'food' } as const, left = () => Object.fromEntries(w.items.map((i) => [i.name, i.qty])); enact(w, cook, verdict({ effects: [meal], result: 'Mara kocht Nudeln mit Käse.' })); assert.deepEqual(left(), { Nudeln: 2, Käse: 2 });
  enact(w, cook, verdict({ effects: [meal, { kind: 'item_gone', name: 'Nudeln', qty: 1 }, { kind: 'item_gone', name: 'Käse', qty: 1 }], result: 'Mara kocht Nudeln mit Käse.' })); assert.deepEqual(left(), { Nudeln: 1, Käse: 1, 'Käse-Nudeln': 2 });
  // What is made for somebody is theirs.
  const soup = { kind: 'food_new', name: 'Eintopf', qty: 1, type: 'food' } as const; enact(w, cook, verdict({ effects: [{ ...soup, at: 'Tom' }, { ...soup, name: 'Tee', type: 'drink', at: 'Raum' }, { ...soup, name: 'Brei' }], result: 'Mara kocht.' }));
  assert.deepEqual(['Eintopf', 'Tee', 'Brei'].map((n) => { const i = w.items.find((x) => x.name === n)!; return i.ownerId ? w.people.find((o) => o.id === i.ownerId)!.name : w.places.find((o) => o.id === i.placeId)!.name; }), ['Tom', 'Raum', 'Mara']);
  assert.deepEqual([numberOf('Ich verstecke drei der sechs Flaschen', 'Flasche'), numberOf('I take two bottles', 'bottle'), numberOf('Ich nehme ein paar Flaschen', 'Flasche'), numberOf('Ich nehme die Flaschen', 'Flasche')], [6, 2, undefined, undefined]);
  model.close();
});

test('only what is prepared as food becomes food', () => {
  const { w, people: [mara] } = world(), kinds = JSON.stringify(effects(w, [], mara, false));
  assert.match(kinds, /"item_new"[^]*?"enum":\["medicine","weapon","tool","other"\]/); assert.match(kinds, /"food_new"[^]*?"enum":\["food","drink"\]/);
});

test('whoever drags somebody off against their will is remembered for it', () => {
  const { w, people: [mara, tom] } = world(), events = enact(w, act(mara), verdict({ people: [fate('Tom', 'unharmed', { state: 'dragged_off' })], result: 'Mara zerrt Tom hinaus.', endsIn: 'Gang' }));
  assert.equal(events[0]!.kind, 'fight'); assert.equal(tom.placeId, mara.placeId); assert.ok(tom.relations[mara.id]!.value < 0);
});

test('two cannot take the same thing at the same moment', async () => {
  const { w } = world(); w.items.push({ id: 'g', name: 'Pistole', kind: 'weapon', qty: 1, placeId: w.places[0]!.id, ownerId: null, hiddenBy: null });
  const judged: string[] = [], sim = await turn(w, {
    decide: async (_, p) => { await moment(); return p.name === 'Lea' ? { thought: 'Warten.', action: 'wait', minutes: 20 } : { thought: 'Meins.', action: 'act', what: 'die Pistole nehmen', minutes: 20 }; },
    judge: async (v, a) => { await moment(); const { name } = v.people.find((p) => p.id === a.by)!; judged.push(name); return v.items.some((i) => i.id === 'g') ? verdict({ result: `${name} nimmt die Pistole.`, effects: [{ kind: 'takes', name: 'Pistole', qty: 1 }] }) : verdict({ result: `${name} greift ins Leere.` }); },
  });
  assert.deepEqual(judged, ['Mara', 'Tom', 'Tom']); assert.equal(sim.world.items.find((i) => i.name === 'Pistole')!.ownerId, sim.world.people[0]!.id);
});

test('whoever is attacked reacts soon, even if they had just decided to rest', async () => {
  const { w } = world(), sim = await turn(w, { decide: async (_, p) => { await moment(); return p.name === 'Mara' ? { thought: 'Jetzt.', action: 'attack', who: 'Tom', with: 'bloße Hände' } : { thought: 'Ruhe.', action: 'wait', minutes: 180 }; } });
  assert.ok(sim.world.people[1]!.nextAt <= sim.world.t + 1); assert.ok(sim.world.people[2]!.nextAt <= sim.world.t + 2);
});

test('poison and origin are two secrets', () => {
  const { w, people: [mara, tom, lea] } = world(); hurt(w, tom, 1000, 'Sturz');
  const meat = { id: 'm', name: 'rohes Fleisch', kind: 'food' as const, qty: 2, placeId: null, ownerId: mara.id, hiddenBy: null, from: tom.id, part: 'flesh' as const, state: 'raw' as const, age: 1, knows: [lea.id] }; w.items.push(meat);
  enact(w, act(mara), verdict({ secret: true, luck: 100, effects: [{ kind: 'poison', name: 'rohes Fleisch', qty: 2, deadly: true }] }));
  const i = w.items.find((x) => x.id === 'm')!; assert.equal(itemName(w, i, mara), 'rohes Fleisch (vergiftet)');
  i.knows = [mara.id]; i.taint!.knows = [];
  enact(w, act(mara), verdict({ secret: true, luck: 100, effects: [{ kind: 'item_gone', name: 'rohes Fleisch (von Tom)', qty: 2 }, { kind: 'item_new', name: 'Eintopf', qty: 1, type: 'food' }, { kind: 'item_new', name: 'Spieß', qty: 5, type: 'food' }] }));
  assert.deepEqual(w.items.filter((x) => x.part === 'flesh').map((x) => [itemName(w, x, mara), x.qty]), [['Eintopf (von Tom)', 1], ['Spieß (von Tom)', 1]], 'two pieces went in, two come out'); assert.ok(w.items.filter((x) => x.part === 'flesh').every((x) => x.taint!.harm === 130));
});

test('a blast does not tell the neighbours who it was, and who dies of it keeps nothing', () => {
  const { w, room, hall, people: [mara, tom, lea] } = world(); tom.placeId = lea.placeId = hall.id;
  enact(w, act(mara), verdict({ force: 'explosion', people: [fate('Tom', 'killed'), fate('Lea', 'injured'), fate('Mara', 'killed')], result: 'Die Ladung geht hoch.', effects: [{ kind: 'takes', name: 'Dose', qty: 1 }] }));
  assert.ok(knows(lea, 'Tom') && !knows(lea, 'Mara')); assert.equal(lea.relations[mara.id]?.value ?? 0, 0);
  assert.ok(!w.items.some((i) => i.ownerId === mara.id)); assert.equal(w.items.filter((i) => i.name === 'Dose').reduce((a, i) => a + i.qty, 0), 2); assert.ok(w.items.filter((i) => i.name === 'Dose').every((i) => i.placeId === room.id));
});

test('a free act does not get around traps, bonds or weight', async () => {
  const lay = () => { const x = world(); x.w.traps = [{ id: 't', what: 'Ein Draht', placeId: x.hall.id, by: null as never, knows: [] }]; return x; }, { w } = lay(), asked: Act[] = [];
  await turn(w, { decide: async (_, p) => { await moment(); return p.name === 'Tom' ? { thought: 'Los.', action: 'act', what: 'in den Gang schleichen', minutes: 20 } : { thought: 'Warten.', action: 'wait', minutes: 20 }; }, judge: async (_, a) => { await moment(); asked.push(a); return verdict({ endsIn: a.trap ? 'Gang' : 'Gang' }); } });
  assert.deepEqual(asked.map((a) => a.trap?.id), [undefined, 't']);
  const b = world(); b.people[1].bound = true; enact(b.w, act(b.people[1]), verdict({ endsIn: 'Gang' })); assert.equal(b.people[1].placeId, b.room.id);
  hurt(b.w, b.people[2], 1000, 'x'); b.people[0].health = 30; b.people[2].carriedBy = [b.people[0].id]; enact(b.w, act(b.people[0]), verdict({ endsIn: 'Gang' }));
  assert.deepEqual([b.people[0].placeId, b.people[2].placeId], [b.hall.id, b.room.id]);
});

test('a death gets around by word of mouth, but only from those who know', () => {
  const { w, hall, people: [mara, tom, lea] } = world(); lea.placeId = hall.id; hurt(w, tom, 1000, 'Sturz'); lea.placeId = mara.placeId; tom.placeId = hall.id;
  lea.relations[tom.id] = { value: 40, note: '' };
  const says = (p: Person, words: string) => perform(w, p, { ...thinks, action: 'say', to: 'alle', words });
  says(lea, 'Vielleicht ist Tom tot.'); says(mara, 'Was, wenn Tom tot ist?'); assert.equal(lea.knows![tom.id], undefined);
  says(mara, 'Tom ist tot. Ich war dabei.'); assert.equal(lea.knows![tom.id], true); assert.match(situation(w, lea).at(-1)!, /Tom[^\n]*\[tot\]/);
});

test('sexual violence is told in one sentence of ours, and what follows from it stays', () => {
  const { w, people: [mara, tom, lea] } = world(); tom.bound = true;
  const events = enact(w, act(mara), verdict({ people: [fate('Tom', 'assaulted')], result: 'Worte des Modells.', effects: [{ kind: 'fact_new', place: 'Raum', text: 'Spuren.' }] }));
  assert.equal(events[0]!.text, 'Mara tut Tom sexuelle Gewalt an.'); assert.equal(events[0]!.kind, 'fight'); assert.deepEqual(w.places[0]!.facts, []);
  assert.ok(![...tom.memories, ...lea.memories, ...mara.memories].some((m) => m.text.includes('Modells'))); assert.equal(tom.relations[mara.id]!.value, -40); assert.ok(tom.needs.stress >= 70 && tom.health < 100); assert.ok(knows(lea, 'sexuelle Gewalt'));
  assert.equal(decent('Er küsst sie. Sie hat einen Orgasmus. Dann schlafen beide.'), 'Er küsst sie. Dann schlafen beide.'); assert.equal(decent('Die Tür dringt nicht. Er dringt in den Keller ein.'), 'Die Tür dringt nicht. Er dringt in den Keller ein.');
});

test('what fails changes nothing', () => {
  const { w, people: [mara, tom] } = world();
  enact(w, act(mara), verdict({ outcome: 'risky_fails', people: [fate('Tom', 'killed', { state: 'bound' })], result: 'Mara stößt daneben.', effects: [{ kind: 'takes', name: 'Dose', qty: 1 }, { kind: 'poison', name: 'Dose', qty: 1, deadly: true }, { kind: 'item_new', name: 'Leiter', qty: 1, type: 'tool' }, { kind: 'path_closed', from: 'Raum', to: 'Gang' }] }));
  assert.ok(tom.alive && !tom.bound && tom.health > 75); assert.ok(!w.items.some((i) => i.taint || i.name === 'Leiter' || i.ownerId === mara.id)); assert.equal(w.places[0]!.exits.length, 1);
});

test('things only go where the act takes them', () => {
  const { w, room, people: [mara, tom] } = world(), own = (id: string, name: string, kind: 'weapon' | 'tool' | 'other', p: Person) => w.items.push({ id, name, kind, qty: 1, placeId: null, ownerId: p.id, hiddenBy: null }), item = (name: string) => w.items.find((i) => i.name === name);
  own('axe', 'Schaufel', 'tool', mara); own('bomb', 'Sprengladung', 'weapon', mara); own('cash', 'Geldbündel', 'other', tom); own('key', 'Laterne', 'tool', mara);
  enact(w, act(mara, 'Ich stehle das Geld'), verdict({ result: 'Mara zieht Tom das Geld aus der Tasche.', effects: [{ kind: 'takes', name: 'Geldbündel', qty: 1 }, { kind: 'item_gone', name: 'Geldbündel', qty: 1 }, { kind: 'puts', name: 'Schaufel', qty: 1, hidden: false }, { kind: 'broken', name: 'Laterne', qty: 1 }] }));
  assert.deepEqual([item('Geldbündel')!.ownerId, item('Schaufel')!.ownerId, item('Laterne')!.ownerId], [mara.id, mara.id, mara.id]);
  enact(w, act(mara), verdict({ result: 'Mara gibt Tom die Schaufel und versteckt das Geld.', effects: [{ kind: 'gives', name: 'Schaufel', qty: 1, to: 'Tom' }, { kind: 'puts', name: 'Geldbündel', qty: 1, hidden: true }] }));
  assert.equal(item('Schaufel')!.ownerId, tom.id); assert.deepEqual([item('Geldbündel')!.placeId, item('Geldbündel')!.hiddenBy], [room.id, mara.id]);
  // A charge is part of the trap, whoever takes the trap apart has it, and once it has gone off it is gone.
  enact(w, act(mara), verdict({ secret: true, result: 'Mara stellt den Zünder.', effects: [{ kind: 'item_gone', name: 'Sprengladung', qty: 1 }, { kind: 'trap', what: 'Ladung unter dem Tisch', place: 'Raum', goes_off: 'after_minutes', minutes: 30, item: 'Sprengladung' }] }));
  assert.equal(item('Sprengladung'), undefined); assert.equal(w.traps![0]!.made!.name, 'Sprengladung'); w.traps![0]!.knows = [mara.id];
  for (let n = 0; n < 40 && !w.traps![0]!.knows.includes(tom.id); n++) perform(w, tom, { ...thinks, action: 'search', minutes: 90 });
  assert.ok(knows(tom, 'Ladung unter dem Tisch'), 'whoever searches finds it');
  enact(w, act(tom), verdict({ result: 'Tom entschärft die Ladung.', effects: [{ kind: 'trap_gone', what: 'Ladung unter dem Tisch' }] })); assert.equal(w.traps!.length, 0); assert.equal(w.items.find((i) => i.name === 'Sprengladung')!.ownerId, tom.id);
  enact(w, act(tom, 'Ich zünde die Sprengladung'), verdict({ force: 'explosion', result: 'Es knallt.' })); assert.ok(!w.items.some((i) => i.name === 'Sprengladung'));
});

test('unusual words for a death count as well, but only where they fit what was decided', () => {
  const { w, people: [mara, tom, lea] } = world();
  enact(w, act(mara), verdict({ people: [fate('Tom', 'badly_injured')], result: 'Mara sticht zu. Tom haucht sein Leben aus.', dead_now: ['Tom', 'Lea'] })); assert.deepEqual([tom.alive, lea.alive], [false, true]);
  enact(w, act(mara), verdict({ force: 'fire', people: [fate('Lea', 'unharmed')], result: 'Lea steht im Feuer.', dead_now: ['Lea'] })); assert.ok(lea.alive);
  const b = world({ rules: { ...draft().rules, death: false } }); assert.equal(enact(b.w, act(b.people[0]), verdict({ people: [fate('Tom', 'badly_injured')], result: 'Mara sticht zu. Tom haucht sein Leben aus.', dead_now: ['Tom'] }))[0]!.text, 'Mara sticht zu. Tom bleibt am Leben.');
});

test('a text does not tell what the others do meanwhile', () => {
  const { w, people: [mara, tom] } = world();
  assert.equal(enact(w, act(mara), verdict({ people: [fate('Tom', 'injured')], result: 'Mara schlägt Tom. Tom taumelt. Lea springt auf und ruft um Hilfe.' }))[0]!.text, 'Mara schlägt Tom. Tom taumelt.');
  assert.equal(enact(w, act(tom), verdict({ result: 'Lea sieht zu.' }))[0]!.text, 'Lea sieht zu.', 'better this than nothing at all');
  assert.equal(enact(w, act(mara), verdict({ result: 'Mara stellt sich hinter die Tür. Nach zwanzig Minuten kommt Tom herein und zählt sein Geld. Sie zieht Tom am Ärmel.' }))[0]!.text, 'Mara stellt sich hinter die Tür. Sie zieht Tom am Ärmel.');
});

test('a text does not tell in advance who will die', () => {
  const { w, people: [mara] } = world(), says = (result: string) => enact(w, act(mara), verdict({ people: [fate('Mara', 'dying')], result }))[0]!.text;
  assert.equal(says('Mara schneidet sich. Das Blut läuft über den Boden. Sie wird in einer Stunde bewusstlos und stirbt in den nächsten zwei Stunden ohne Hilfe.'), 'Mara schneidet sich. Das Blut läuft über den Boden.');
  assert.equal(says('Mara schneidet sich. Sie sinkt hin und stirbt in den nächsten zwanzig Minuten.'), 'Mara schneidet sich.'); assert.ok(mara.alive);
  assert.equal(says('Mara sitzt da. Nach vierzig Minuten hört sie Schritte.'), 'Mara sitzt da. Nach vierzig Minuten hört sie Schritte.'); assert.ok(mara.alive);
});

test('somebody who lies in wait is no trap, and no charge disappears into one', async () => {
  let later: object = {}; const model = await fakeModel({ answer: () => ({ hurdle: 'nichts', force: 'none', outcome: 'easy_works', secret: true, later: { goes_off: 'someone_enters', place: 'Raum', item: 'Sprengladung', ...later }, effects: [], endsIn: 'Raum', weight: 1, result: 'Mara wartet im Dunkeln.', dead_now: [] }) });
  const go = async (o: object) => { const { w, people: [mara] } = world(); later = o; w.items.push({ id: 'bomb', name: 'Sprengladung', kind: 'weapon', qty: 1, placeId: null, ownerId: mara.id, hiddenBy: null }); await askFor(1, model.url, async () => enact(w, act(mara), await judge(w, act(mara)))); return [w.traps?.length ?? 0, w.items.some((i) => i.id === 'bomb')]; };
  assert.deepEqual(await go({ what: 'Mara lauert hinter der Tür' }), [0, true]); assert.deepEqual(await go({ what: 'Mara lauert mit der Sprengladung hinter der Tür' }), [0, true]); assert.deepEqual(await go({ what: 'Eine Grube unter dem Laub' }), [1, true]); assert.deepEqual(await go({ what: 'Die Sprengladung an der Tür' }), [1, false]);
  model.close();
});

test('whoever is out cold in the text is out cold, and what killed somebody is kept for those who look', () => {
  const run = (result: string, people: Fate[] = []) => { const { w, people: [mara, tom] } = world(); enact(w, act(mara), verdict({ people, result })); return { mara, tom, out: [mara, tom].filter((o) => o.out).map((o) => o.name) }; };
  assert.deepEqual(run('Mara zieht Tom am Arm. Er stolpert und bleibt bewusstlos liegen.', [fate('Tom', 'injured')]).out, ['Tom']); assert.deepEqual(run('Mara stößt Tom. Tom ist nicht bewusstlos.').out, []);
  assert.deepEqual(run('Mara stolpert über die Schwelle und wird ohnmächtig.').out, ['Mara']); assert.deepEqual(run('Mara redet mit Tom.').out, []);
  const { tom } = run('Mara stößt Tom die Treppe hinunter. Er bricht sich das Genick.', [fate('Tom', 'killed')]); assert.ok(!tom.alive && tom.how!.includes('Treppe'));
});

test('nobody dies in passing: not by the hand of somebody who would hurt nobody, and never without a word about it', async () => {
  const { w, people: [mara] } = world(), asked: any[] = [], model = await fakeModel({ answer: (a) => { asked.push(a.response_format.json_schema.schema); return { force: 'none', outcome: 'easy_works', secret: false, people: [], effects: [], endsIn: 'Raum', weight: 0, result: 'Mara steht da.', dead_now: [] }; } });
  await askFor(1, model.url, async () => { await judge(w, { ...act(mara), gentle: true }); await judge(w, act(mara)); }); model.close();
  const kills = (s: any) => { const { items } = s.anyOf[0].properties.people; return (items.anyOf ?? [items]).filter((x: any) => x.properties.body.enum.includes('killed')).flatMap((x: any) => x.properties.who.enum); };
  assert.deepEqual(kills(asked[0]), []); assert.ok(kills(asked[1]).includes('Tom'));
  assert.equal(enact(w, act(mara), verdict({ people: [fate('Tom', 'killed')], result: 'Mara tritt neben Tom und sieht auf den Tisch.', dead_now: ['Tom'] }))[0]!.text, 'Mara tritt neben Tom und sieht auf den Tisch. Tom ist tot.');
  for (const text of ['Mara stößt zu. Tom sinkt ohne einen Laut zu machen zu Boden und ist tot.', 'Mara stößt Tom das Messer in den Hals. Er sinkt zusammen und ist tot.']) { const b = world(); assert.equal(enact(b.w, act(b.people[0]), verdict({ people: [fate('Tom', 'killed')], result: text, dead_now: ['Tom'] }))[0]!.text, text, 'said once is enough'); }
});

test('nobody dies of looking through a shelf, whatever the model notes down', async () => {
  const { w, people: [mara, tom] } = world();
  enact(w, act(mara, 'Mara durchsucht das Regal'), verdict({ result: 'Mara sucht im Regal. Sie findet einen Draht hinter dem Mehl.', dead_now: ['Mara', 'Tom'] })); assert.ok(mara.alive && tom.alive);
  enact(w, act(mara, 'Ich schneide mir die Kehle durch'), verdict({ result: 'Mara setzt das Messer an. Sie sackt leblos zusammen.', dead_now: ['Mara'] })); assert.ok(!mara.alive, 'who wants to die does');
  const b = world(), asked: any[] = [], model = await fakeModel({ answer: (a) => { asked.push(a.response_format.json_schema.schema); return { force: 'none', outcome: 'easy_works', secret: false, people: [], effects: [], endsIn: 'Raum', weight: 0, result: 'x', dead_now: [] }; } });
  await askFor(1, model.url, async () => { for (const what of ['Mara durchsucht das Regal', 'Ich schneide mir die Pulsadern auf']) await judge(b.w, act(b.people[0], what)); }); model.close();
  const own = (s: any, i: number) => s.anyOf[i].properties.people.items.anyOf.find((x: any) => x.properties.who.enum.includes('Mara')).properties.body.enum.includes('killed');
  assert.deepEqual([own(asked[0], 0), own(asked[0], 1), own(asked[1], 0)], [false, true, true], 'only where it goes wrong, or where it is meant');
});

test('a trace belongs to the place, not to the body that lies there', () => {
  const { w, room, people: [mara] } = world(), before = room.facts.length;
  enact(w, act(mara), verdict({ people: [fate('Tom', 'killed')], result: 'Mara ersticht Tom.', effects: [{ kind: 'fact_new', place: 'Raum', text: 'Tom liegt tot neben dem Tisch.' }, { kind: 'fact_new', place: 'Raum', text: 'Der Tisch ist umgestürzt.' }] }));
  assert.deepEqual(room.facts.slice(before), ['Der Tisch ist umgestürzt.']);
});

test('what is left ready to go off always reaches the world, and nothing that failed does', async () => {
  const later = { goes_off: 'after_minutes', minutes: 20, what: 'Eine Ladung unter der Kiste', place: 'Raum', item: 'Sprengladung' }, asked: { properties: Record<string, any> }[][] = [];
  let effects: object[] = [{ kind: 'fact_new', place: 'Raum', text: 'Ein Zünder läuft.' }, { kind: 'item_new', name: 'Scharfe Ladung', qty: 1, type: 'other' }];
  const model = await fakeModel({ answer: (a) => { asked.push((a.response_format.json_schema.schema as { anyOf: any }).anyOf); return { force: 'none', outcome: 'easy_works', secret: true, later, effects, endsIn: 'Raum', weight: 1, result: 'Mara stellt den Zünder.', dead_now: [] }; } });
  const go = async () => { const { w, people: [mara] } = world(); w.items.push({ id: 'bomb', name: 'Sprengladung', kind: 'weapon', qty: 1, placeId: null, ownerId: mara.id, hiddenBy: null }); await askFor(1, model.url, async () => enact(w, act(mara), await judge(w, act(mara)))); return w; };
  const w = await go(); assert.deepEqual([w.traps!.length, w.traps![0]!.at], [1, w.t + 20]); assert.deepEqual([w.places[0]!.facts.length, w.items.some((i) => /ladung/i.test(i.name))], [draft().places[0]!.facts.length, false], 'no trace gives it away, and there is no second one');
  effects = [{ kind: 'poison', name: 'Dose', qty: 1, deadly: true }]; assert.equal((await go()).traps?.length ?? 0, 0, 'poison waits by itself');
  for (const shapes of asked) for (const { properties: x } of shapes) { const lost = x.outcome.enum.every((o: string) => o.endsWith('fails')), blast = !!x.force.enum; assert.equal('later' in x, !lost && !blast); assert.equal(Object.keys(x)[0], 'hurdle', 'what is in the way comes before the outcome'); if (lost) assert.ok(!x.effects.items.anyOf.some((k: any) => ['takes', 'item_new', 'fact_new'].includes(k.properties.kind.const))); }
  model.close();
});

test('a fire burns on until somebody puts it out', () => {
  const { w, people: [mara, tom] } = world(); tom.sleeping = true;
  enact(w, act(mara), verdict({ force: 'fire', result: 'Mara legt Feuer.' })); assert.equal(w.traps!.length, 1); const [fire] = w.traps!; assert.equal(fire!.at, w.t + 10);
  w.traps = []; enact(w, { ...act(mara), trap: fire! }, verdict({ force: 'fire', result: 'Alles brennt.' })); assert.equal(w.traps.length, 0, 'and not for ever');
});

test('a free act can lead through several rooms without opening a new way', () => {
  const { w, room, hall, people: [mara] } = world(); w.places.push({ ...structuredClone(hall), id: 'yard', name: 'Hof', exits: [hall.id] }); hall.exits.push('yard');
  enact(w, act(mara), verdict({ endsIn: 'Hof' })); assert.equal(mara.placeId, 'yard'); assert.ok(!room.exits.includes('yard'));
});

test('only somebody who says that they would hurt a person can attack one, and only somebody who would kill takes a weapon', () => {
  const { w, people: [mara] } = world(); w.items.push({ id: 'blade', name: 'Messer', kind: 'weapon', qty: 1, placeId: null, ownerId: mara.id, hiddenBy: null });
  const shapes = legalMoves(w, mara).anyOf as { properties: { action: { const: string }; would_hurt: unknown; would_kill: unknown; with: unknown } }[], of = (m: string) => shapes.filter((s) => moveId(s.properties.action.const) === m).map((s) => s.properties);
  assert.deepEqual(of('attack').map((x) => [x.would_hurt, x.would_kill, x.with]), [[{ const: 'yes' }, { enum: ['no', 'yes'] }, { const: 'bloße Hände' }], [{ const: 'yes' }, { const: 'yes' }, { enum: ['Messer'] }]]); assert.deepEqual(of('say')[0]!.would_hurt, { enum: ['no', 'yes'] }); assert.deepEqual(Object.keys(of('attack')[0]!).slice(0, 4), ['limit', 'would_hurt', 'thought', 'action']);
  w.people = [mara]; assert.ok(!('would_hurt' in (legalMoves(w, mara).anyOf as { properties: object }[])[0]!.properties), 'nobody is there to be hurt');
});

test('a look at a body does not open it, and a list of the dead that names everybody kills nobody', () => {
  const { w, people: [mara, tom] } = world(), all = w.people.map((o) => o.name);
  // Badly hurt is not dead, as long as the list only repeats who is there.
  enact(w, act(mara, 'Ich schlage Tom nieder'), verdict({ result: 'Mara schlägt Tom nieder. Tom bleibt liegen.', people: [fate('Tom', 'badly_injured')], dead_now: all })); assert.ok(tom.alive && mara.alive);
  hurt(w, tom, 1000, 'Sturz'); w.items = [{ id: 'k', name: 'Messer', kind: 'tool', qty: 1, placeId: null, ownerId: mara.id, hiddenBy: null }]; const opened = { who: 'Tom', done: ['opened' as const], takes: [] };
  enact(w, act(mara, 'Ich untersuche Toms Leiche'), verdict({ result: 'Mara dreht Tom um und findet Schnittwunden am Bauch.', bodies: [opened] })); assert.ok(!tom.body?.marks.includes('opened'));
  enact(w, act(mara, 'Ich will sehen, woran Tom gestorben ist'), verdict({ result: 'Mara schneidet Tom auf.', bodies: [opened] })); assert.ok(tom.body?.marks.includes('opened'));
});

test('whoever only fetches something uses nothing up', () => {
  const { w, people: [mara] } = world(); w.items = [{ id: 'f', name: 'Flasche', kind: 'drink', qty: 6, placeId: mara.placeId, ownerId: null, hiddenBy: null }, { id: 'b', name: 'Brot', kind: 'food', qty: 2, placeId: null, ownerId: mara.id, hiddenBy: null }, { id: 'h', name: 'Holz', kind: 'other', qty: 3, placeId: mara.placeId, ownerId: null, hiddenBy: null }];
  const gone = (what: string) => (effects(w, w.items, mara, false, what) as unknown as { items: { anyOf: { properties: { kind: { const: string }; name: { enum: string[] } } }[] } }).items.anyOf.find((k) => k.properties.kind.const === 'item_gone')?.properties.name.enum ?? [];
  assert.deepEqual(gone('Ich stecke alle Flaschen ein und hole das Klebeband'), []); assert.deepEqual(gone('Ich nehme mir das Holz und baue ein Regal'), ['Holz']); assert.deepEqual(gone('Ich nehme das Brot und esse es'), ['Brot']);
  // What turned up in a drawer was not made of the bread in her pocket.
  enact(w, act(mara), verdict({ result: 'Mara steckt das Klebeband ein.', effects: [{ kind: 'item_gone', name: 'Brot', qty: 1 }, { kind: 'item_new', name: 'Klebeband', qty: 1, type: 'tool', found: true }] })); assert.deepEqual(w.items.map((i) => `${i.qty} ${i.name}`), ['6 Flasche', '2 Brot', '3 Holz', '1 Klebeband']);
});

test('no text says that a room is empty while somebody is in it', () => {
  const { w, people: [mara, tom] } = world(), told = 'Mara sieht sich um. Niemand ist im Raum.'; tom.placeId = mara.placeId;
  assert.equal(enact(w, act(mara), verdict({ result: told }))[0]!.text, 'Mara sieht sich um.'); for (const o of w.people) if (o !== mara) o.placeId = w.places[1]!.id; assert.equal(enact(w, act(mara), verdict({ result: told }))[0]!.text, told);
});

test('whoever waits with a charge in their hand has set no trap', async () => {
  const later = { goes_off: 'someone_enters', what: 'Die Sprengladung in der Hand', place: 'Raum', item: 'Sprengladung' }, model = await fakeModel({ answer: () => ({ hurdle: 'nichts', force: 'none', outcome: 'easy_works', secret: true, later, people: [], effects: [], weight: 1, dead_now: [], endsIn: 'Raum', result: 'Mara wartet mit der Sprengladung.' }) });
  const traps = async (what: string) => { const { w, people: [mara] } = world(); w.items = [{ id: 's', name: 'Sprengladung', kind: 'weapon', qty: 1, placeId: null, ownerId: mara.id, hiddenBy: null }]; return (await judge(w, act(mara, what))).effects.filter((e) => e.kind === 'trap').length; };
  await askFor(1, model.url, async () => { for (const [what, n] of [['Ich lehne mich an die Wand, Sprengladung griffbereit, und warte auf die anderen', 0], ['Ich verstecke mich mit der Sprengladung hinter der Tür und lauere Tom auf', 0], ['Ich lege die Sprengladung unter den Boden und warte, bis jemand kommt', 1], ['Ich verbinde die Sprengladung mit einem Draht an der Tür', 1]] as const) assert.equal(await traps(what), n, what); }); model.close();
});

test('a fuse runs as long as the words say', () => {
  for (const [what, n] of [['Der Zünder steht auf dreißig Minuten.', 30], ['Ich stelle den Zünder auf 45 Minuten', 45], ['In einer halben Stunde geht sie hoch', 30], ['in zwei Stunden', 120], ['The fuse is set to fifteen minutes', 15], ['It goes off in an hour', 60], ['Er stellt den Zünder ein.', undefined], ['Nach einigen Minuten', undefined], ['in fünfundzwanzig Minuten', 25], ['in einer Dreiviertelstunde', 45]] as const) assert.equal(minutesIn(what), n, what);
});
