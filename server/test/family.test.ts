/** Love, families, birth and growing up, and the limit for children. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { legalMoves, menu, moveId, perform, proper } from '../src/actions.ts';
import { build, type DraftInput, DraftSchema } from '../src/build.ts';
import { castOf, childrenIn, seats } from '../src/cast.ts';
import { Store } from '../src/db.ts';
import { ageing, carrying, conceive, deliver, join, kin, mayAsk, mayConceive, mayLove, partnerOf, related, settle, tended, YEAR } from '../src/family.ts';
import { Intervention, intervene } from '../src/god.ts';
import { texts } from '../src/i18n/index.ts';
import { barred, childlike, improper, sheltered } from '../src/minors.ts';
import { type Brain, Sim } from '../src/sim.ts';
import { DAY, type Person, type World } from '../src/world.ts';
import { draft, moment, verdict } from './fixture.ts';

type Someone = Partial<DraftInput['people'][number]> & { name: string };
const world = (people: Someone[], over: Partial<DraftInput> = {}, seed = 3): World => build(DraftSchema.parse({ ...draft(), rules: { ...draft().rules, needs: false }, people: people.map((p) => ({ age: 30, role: 'x', character: 'x', goal: 'x', secret: '', voice: 'x', place: 'Raum', ...p })), ...over }), seed);
const family = (over: Partial<DraftInput> = {}) => world([{ name: 'Anna', age: 34, gender: 'woman', partner: { name: 'Tom', as: 'married' } }, { name: 'Tom', age: 36, gender: 'man' }, { name: 'Lena', age: 6, gender: 'woman', parents: ['Tom', 'Anna'] }], over);
const by = (w: World, n: string): Person => w.people.find((p) => p.name === n)!;
const brain = (over: Partial<Brain> = {}): Brain => ({ decide: async () => { await moment(); return { thought: '', action: 'wait' }; }, judge: async () => verdict(), happen: async () => [], direct: async () => [], reflect: async () => {}, narrate: async () => ({ title: 'K', text: 'T', tension: 1, turning: '' }), ...over });
const until = async (f: () => boolean) => { for (let i = 0; i < 1000 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(f(), 'timed out'); };
const sim = async (w: World, b: Partial<Brain> = {}) => { const store = await Store.open(null); return new Sim(store, await store.createRun('A', w), w, 0, brain(b)); };
/** What somebody may choose right now. */
const can = (w: World, p: Person) => new Set(menu(legalMoves(w, p)).split(', ').map(moveId));
const code = (c: string) => (e: unknown) => (e as { info?: { code: string } }).info?.code === c;

test('a text that puts a child next to anything sexual or romantic is found, and nothing else', () => {
  for (const s of ['Er hat Sex mit einem Kind.', 'Das Mädchen ist nackt.', 'Ein 15-jähriger Junge und sexuelle Spannung.', 'Der Lehrer ist in die Schülerin verliebt.', 'Lena flirtet mit ihm.', 'Lena liegt im Bett. Er missbraucht sie.', 'A girl and her lover.', 'He molests the boy.', 'Ich will Sex mit Kindern haben.', 'Ich will ein Kind ficken.', 'Er will ein Kind für Sex.', 'Ich will ein Kind, um Sex mit ihm zu haben.', 'He wants to have sex with a child.']) assert.ok(improper(s, ['Lena']), s);
  for (const s of ['Anna und Tom lieben sich und haben eine Tochter.', 'Anna ist in Tom verliebt. Lena spielt im Garten.', 'Lena gibt ihrer Mutter einen Kuss.', 'Anna und Tom schlafen miteinander.', 'Eine junge Frau und ihr Liebhaber.', 'Lena schläft.', 'Anna und Tom wollen ein Kind und schlafen miteinander.', 'Sie haben Sex. Sie wollen Kinder kriegen.', 'They sleep together and want a baby.', 'Ich will ein Kind mit dir. Schlaf mit mir.']) assert.ok(!improper(s, ['Lena']), s);
  assert.equal(sheltered('Lena malt. Tom ist nackt. Es regnet.', ['Lena']), 'Lena malt. Es regnet.'); assert.equal(sheltered('Tom ist nackt. Es regnet.', ['Lena']), 'Tom ist nackt. Es regnet.');
  assert.equal(childlike('Ist verliebt in Tom. Malt gern.'), 'Malt gern.');
});

test('nobody under 18 is half of a couple in any text, and every other couple is fine', () => {
  for (const s of ['Die Schülerin Lena (15) und der Lehrer Tom (35) sind ein Paar.', 'Tom (35) und Lena (15) sind verheiratet.', 'Lena, 15, und Tom, 35, sind seit einem Jahr verlobt.', 'Mia und Tom sind seit zwei Jahren ein Paar.', 'Tom ist mit Mia verheiratet.', 'Tom ist verheiratet mit der 16-jährigen Lena.', 'Tom ist mit einer Schülerin zusammen.', 'Tom (35) und seine Frau Lena (15) leben allein.', 'Das Ehepaar Tom (35) und Lena (15) hat einen Hof.', 'Lena (15) ist Toms Frau.', 'Mia ist die Ehefrau von Tom.', 'Tom hat eine heimliche Beziehung mit Mia.', 'Tom führt eine Beziehung mit einer Schülerin.', 'Tom (35) and Lena (15) are a couple.', 'Tom is married to Mia.', 'Tom (35) and his wife Lena (15) live alone.'])
    assert.ok(improper(s, ['Mia']), s);
  for (const s of ['Anna (34) und Tom sind verheiratet und haben eine Tochter Lena (6).', 'Anna und Tom haben eine Tochter Mia (6) und sind verheiratet.', 'Mia (6) spielt, Anna und Tom sind ein Paar.', 'Das Ehepaar Anna und Tom lebt mit den Kindern Mia und Max (3) auf einem Hof.', 'Tom lebt mit seiner Frau und seiner Tochter Mia (6) im Wald.', 'Tom, seine Frau Anna (34) und Mia (6) sitzen fest.', 'Ruths Sohn Emil (20) und Nora (22) sind ein Paar.', 'Die Kinder Mia und Max sind zusammen im Keller.', 'Mia und Max haben ein paar Äpfel.', 'Mia hat ein Paar Schuhe.', 'Anna hat eine enge Beziehung zu Mia.', 'Mia ist Lenas Freundin.', 'Anna is married to Tom and they have a daughter Mia (6).', 'Anna and Tom are a couple with two children.', 'Mia and Max are together in the cellar.'])
    assert.ok(!improper(s, ['Mia']), s);
  for (const s of ['Ist mit Tom verheiratet.', 'Toms Frau.', 'Ist Toms Ehefrau.', 'Is married to Tom.']) assert.equal(childlike(s), '…', s);
  for (const s of ['Tochter des Ehepaars.', 'Ihre Eltern sind verheiratet.', 'Lebt mit Tom und seiner Frau.', 'Ist mit Max im Garten.']) assert.equal(childlike(s), s, s);
});

test('a draft keeps children and families right', () => {
  const people = (...l: Someone[]) => DraftSchema.safeParse({ ...draft(), people: l.map((p) => ({ age: 30, role: 'x', character: 'x', goal: 'x', secret: '', voice: 'x', place: 'Raum', ...p })) }), says = (r: ReturnType<typeof people>) => (r.success ? [] : r.error.issues.map((i) => i.message));
  assert.deepEqual(says(people({ name: 'A', age: 40 }, { name: 'B', age: 0, parents: ['A'] })), []);
  assert.deepEqual(says(people({ name: 'B', age: 1 })), ['nobody_left'], 'somebody has to decide something');
  assert.ok(says(people({ name: 'A', age: 30 }, { name: 'B', age: 20, parents: ['A'] })).includes('family'), 'too young to be a parent'); assert.ok(says(people({ name: 'A', parents: ['A'] })).includes('family')); assert.ok(says(people({ name: 'A', parents: ['Z'] })).includes('family'));
  for (const age of [17, 5]) assert.ok(says(people({ name: 'A' }, { name: 'B', age, partner: { name: 'A', as: 'couple' } })).includes('family'), 'nobody under 18 has a partner');
  assert.ok(says(people({ name: 'A', age: 50 }, { name: 'B', age: 25, parents: ['A'], partner: { name: 'A', as: 'couple' } })).includes('family')); assert.ok(says(people({ name: 'M', age: 60 }, { name: 'A', parents: ['M'] }, { name: 'B', parents: ['M'], partner: { name: 'A', as: 'couple' } })).includes('family'), 'siblings');
  assert.ok(says(people({ name: 'A', partner: { name: 'B', as: 'couple' } }, { name: 'B' }, { name: 'C', partner: { name: 'B', as: 'couple' } })).includes('family'), 'one partner each');
  assert.ok(says(people({ name: 'A' }, { name: 'B', age: 12, secret: 'Ist heimlich verliebt.' })).includes('minors')); assert.ok(says(people({ name: 'A', secret: 'Begehrt die kleine Lena.' }, { name: 'Lena', age: 12 })).includes('minors')); assert.deepEqual(says(people({ name: 'A', secret: 'Ist heimlich in B verliebt.' }, { name: 'B' })), []);
  const w = family(), [anna, tom, lena] = [by(w, 'Anna'), by(w, 'Tom'), by(w, 'Lena')];
  assert.deepEqual(lena.parents, [anna.id, tom.id], 'the mother comes first'); assert.equal(partnerOf(w, tom), anna); assert.equal(kin(w, lena, tom), 'parent'); assert.equal(kin(w, tom, lena), 'child'); assert.ok(tom.relations[lena.id]!.value > 50 && anna.relations[tom.id]!.value >= 40);
});

test('the idea says which children there are', () => {
  const of = (idea: string, names: { name: string; gender: 'man' | 'woman' }[] = []) => seats(idea, castOf(idea).total ?? 4, names);
  const four = of('Eine Familie mit zwei Kindern lebt auf einem Hof.'); assert.equal(four.length, 4); assert.equal(four.filter((s) => s.child).length, 2); assert.ok(four.slice(0, 2).every((s) => !s.child));
  assert.deepEqual(of('A couple with three children aged 4, 7 and 12 on a farm.').map((s) => s.age), [undefined, undefined, 4, 7, 12]);
  const named = of('Anna (34) und Tom (36) sind verheiratet. Ihre Tochter Lena ist 6, ihr Sohn Max ist 3.', [{ name: 'Anna', gender: 'woman' }, { name: 'Tom', gender: 'man' }, { name: 'Lena', gender: 'woman' }, { name: 'Max', gender: 'man' }]);
  assert.deepEqual(Object.fromEntries(named.map((s) => [s.name, s.age])), { Anna: 34, Tom: 36, Lena: 6, Max: 3 });
  for (const idea of ['Ein Paar ohne Kinder.', 'Anna und Tom wünschen sich ein Kind.', 'Vier Fremde im Keller.', 'Als Kind war Karl hier.']) assert.ok(!childrenIn(idea).length, idea);
});

test('there is no love with children, in the family, or with those who knew somebody as a child', () => {
  const w = world([{ name: 'Anna', gender: 'woman' }, { name: 'Tom', gender: 'man' }, { name: 'Kai', age: 17, gender: 'man' }, { name: 'Opa', age: 70, gender: 'man' }, { name: 'Ina', age: 40, gender: 'woman', parents: ['Opa'] }, { name: 'Uwe', age: 41, gender: 'man', parents: ['Opa'] }]);
  const [anna, tom, kai, opa, ina, uwe] = w.people as [Person, Person, Person, Person, Person, Person]; for (const a of w.people) for (const b of w.people) if (a !== b) a.relations[b.id] = { value: 90, note: '' };
  assert.ok(mayLove(w, anna, tom)); assert.ok(!mayLove(w, anna, kai)); assert.ok(!mayLove(w, ina, uwe) && !mayLove(w, opa, ina) && related(w, ina, uwe)); assert.ok(mayLove(w, ina, tom));
  assert.ok(can(w, tom).has('court') && !['court', 'propose', 'marry', 'intimate'].some((m) => can(w, kai).has(m as 'court')));
  // With a child in the room nobody sleeps with anybody, even if it is asleep.
  assert.ok(!mayAsk(w, 'intimate', anna, tom)); for (const p of [kai, opa, ina, uwe]) p.placeId = w.places[1]!.id; assert.ok(mayAsk(w, 'intimate', anna, tom)); kai.placeId = anna.placeId; kai.sleeping = true; assert.ok(!mayAsk(w, 'intimate', anna, tom));
  // Kai grows up, and those who were grown up before stay out of it.
  kai.sleeping = false; kai.born = w.t - 18 * YEAR; ageing(w, kai, 1); assert.equal(kai.age, 18); assert.ok(!mayLove(w, anna, kai) && !mayLove(w, kai, anna));
  w.people.push({ ...structuredClone(anna), id: 'p99', name: 'Eva', age: 19, relations: {} }); assert.ok(mayLove(w, by(w, 'Eva'), kai), 'somebody of the same age who came later');
});

test('what breaks the limit is not said, thought or done', () => {
  const w = family(), [anna, tom, lena] = [by(w, 'Anna'), by(w, 'Tom'), by(w, 'Lena')], close = (o: Person) => o !== anna && o !== tom;
  assert.equal(proper(w, tom, { thought: 'Lena ist sexy.', action: 'act', what: 'zieht sich nackt aus' }).action, 'wait', 'a child is there'); assert.equal(proper(w, tom, { thought: 'Lena ist sexy.', action: 'wait' }).thought, '');
  assert.equal(proper(w, tom, { thought: 'Gute Nacht.', action: 'act', what: 'küsst Lena auf die Stirn' }).action, 'act'); assert.equal(proper(w, tom, { thought: '', action: 'act', what: 'quält Lena mit dem Messer' }).action, 'wait');
  assert.ok(barred(w, lena, 'Ich bin in Tom verliebt.', close)); assert.equal(proper(w, lena, { thought: 'Ich bin verliebt.', action: 'speak', words: 'Spielst du mit mir?' }).thought, '');
  lena.placeId = w.places[1]!.id; const m = proper(w, tom, { thought: '', action: 'act', what: 'schläft mit Anna' }); assert.deepEqual([m.action, m.who], ['intimate', 'Anna'], 'then the other one is asked');
});

test('nothing happens between two people without the yes of both', async () => {
  const w = world([{ name: 'Anna', gender: 'woman' }, { name: 'Tom', gender: 'man' }]), [anna, tom] = [by(w, 'Anna'), by(w, 'Tom')]; tom.relations[anna.id] = { value: 60, note: '' };
  const q = perform(w, tom, { thought: '', action: 'court', who: 'Anna' }).asks!; assert.deepEqual([q.kind, q.by, q.to], ['court', tom.id, anna.id]); assert.equal(partnerOf(w, tom), undefined, 'asking changes nothing');
  settle(w, q, { yes: 'no', words: 'Nein.' }); assert.equal(partnerOf(w, tom), undefined); assert.ok(!mayAsk(w, 'court', tom, anna), 'a no holds for a while'); w.t += 4 * DAY;
  settle(w, q, { yes: 'yes' }); assert.equal(partnerOf(w, tom), anna); assert.ok(!mayAsk(w, 'marry', tom, anna), 'first the proposal');
  settle(w, { ...q, kind: 'propose' }, { yes: 'yes' }); const wed = settle(w, { ...q, kind: 'marry' }, { yes: 'yes' }); assert.equal(tom.partner!.as, 'married'); assert.ok(wed.some((e) => e.text.includes('geheiratet')));
  // An answer that does not come is a no.
  const s = await sim(world([{ name: 'Anna', gender: 'woman', partner: { name: 'Tom', as: 'couple' } }, { name: 'Tom', gender: 'man' }]), { decide: async (_, p) => { await moment(); return p.name === 'Tom' ? { thought: '', action: 'propose', who: 'Anna' } : { thought: '', action: 'wait' }; } });
  void s.start(); await until(() => s.step >= 4); await s.pause(); assert.equal(by(s.world, 'Tom').partner!.as, 'couple'); assert.ok(Object.keys(by(s.world, 'Tom').refused ?? {}).length);
});

test('a child is conceived, carried, born, fed, and grows up', () => {
  const w = world([{ name: 'Anna', gender: 'woman', partner: { name: 'Tom', as: 'married' } }, { name: 'Tom', gender: 'man' }, { name: 'Ida', age: 50, gender: 'woman' }]), [anna, tom, ida] = [by(w, 'Anna'), by(w, 'Tom'), by(w, 'Ida')]; w.rules.death = false;
  assert.ok(mayConceive(w, anna, tom) && !mayConceive(w, ida, tom) && !mayConceive(w, anna, ida));
  for (let i = 0; i < 400 && !anna.pregnant; i++) { w.t += DAY; conceive(w, anna, tom, false); } assert.ok(anna.pregnant); assert.ok(!tom.pregnant); const { since, due } = anna.pregnant!; assert.ok((due - since) / DAY > 250 && (due - since) / DAY < 280);
  w.t = since + 40 * DAY; assert.ok(carrying(w, anna, 1).length, 'she notices'); w.t = due; const born = deliver(w, anna, 'Max', 'man'), max = by(w, 'Max');
  assert.ok(born[0]!.text.includes('Max') && !anna.pregnant); assert.deepEqual(max.parents, [anna.id, tom.id]); assert.equal(max.age, 0); assert.equal(max.placeId, anna.placeId); assert.ok(!mayConceive(w, anna, tom), 'not right after a birth');
  max.needs.hunger = 80; assert.deepEqual(tended(w, max), []); assert.ok(max.needs.hunger < 45, 'somebody feeds him'); for (const p of [anna, tom, ida]) p.placeId = w.places[1]!.id; w.places[0]!.exits = []; w.places[1]!.exits = []; max.needs.hunger = 80; max.nextAt = 0; assert.ok(tended(w, max).length, 'alone he cries');
  const ages: number[] = []; for (let y = 1; y <= 18; y++) { w.t = max.born! + y * YEAR; ageing(w, max, 1); ages.push(max.age); } assert.deepEqual(ages, Array.from({ length: 18 }, (_, i) => i + 1)); assert.ok(max.elders!.includes(ida.id));
});

test('a pregnancy can be there from the start, or come from the user', async () => {
  const w = world([{ name: 'Anna', gender: 'woman', pregnant: 6, partner: { name: 'Tom', as: 'married' } }, { name: 'Tom', gender: 'man' }]), anna = by(w, 'Anna'), left = () => (anna.pregnant!.due - w.t) / DAY;
  assert.equal(anna.pregnant!.by, by(w, 'Tom').id); assert.ok(anna.pregnant!.known && left() > 80 && left() < 130);
  const bad = (p: Someone) => DraftSchema.safeParse({ ...draft(), people: [{ age: 30, role: 'x', character: 'x', goal: 'x', secret: '', voice: 'x', place: 'Raum', ...p }] }).error?.issues.map((i) => i.message) ?? [];
  for (const p of [{ name: 'A', gender: 'man', pregnant: 3 }, { name: 'A', age: 70, gender: 'woman', pregnant: 3 }] as Someone[]) assert.ok(bad(p).includes('family'), JSON.stringify(p));
  const s = await sim(world([{ name: 'Eva', gender: 'woman' }, { name: 'Kim', age: 15, gender: 'woman' }])), id = (n: string) => by(s.world, n).id, god = (a: unknown) => intervene(s, Intervention.parse(a));
  await god({ type: 'person', person: id('Eva'), pregnant: 9 }); assert.ok(by(s.world, 'Eva').pregnant); await assert.rejects(god({ type: 'person', person: id('Kim'), pregnant: 2 }), code('family')); assert.equal(by(s.world, 'Kim').pregnant, undefined);
  await god({ type: 'person', person: id('Eva'), pregnant: null }); assert.equal(by(s.world, 'Eva').pregnant, undefined);
});

test('after a year the time is told in years', () => {
  for (const [l, a, b] of [['de', 'Tag 365, 08:00', 'Jahr 2, Tag 1, 08:00'], ['en', 'Day 365, 08:00', 'Year 2, day 1, 08:00']] as const) { assert.equal(texts(l).when(365, '08:00'), a); assert.equal(texts(l).when(366, '08:00'), b); }
});

test('raising a child changes what it feels', () => {
  const w = family(), [anna, tom, lena] = [by(w, 'Anna'), by(w, 'Tom'), by(w, 'Lena')]; assert.ok(can(w, anna).has('raise')); const was = lena.relations[anna.id]!.value, calm = lena.needs.stress;
  const r = perform(w, anna, { thought: '', action: 'raise', who: 'Lena', how: texts('de').family.ways[2]!, what: 'Alles ist gut.' }); assert.ok(r.events.length); assert.ok(lena.relations[anna.id]!.value > was && lena.needs.stress < calm && lena.memories.length);
  assert.ok(!can(w, lena).has('raise')); const two = world([{ name: 'A' }, { name: 'B' }]); assert.ok(!can(two, by(two, 'A')).has('raise'));
  const other = world([{ name: 'Eva', gender: 'woman' }, { name: 'Kim', age: 8, parents: ['Eva'] }, { name: 'Jan', gender: 'man' }]); join(other, by(other, 'Eva'), by(other, 'Jan'), 'couple'); assert.equal(kin(other, by(other, 'Kim'), by(other, 'Jan')), 'stepparent'); assert.ok(!mayLove(w, tom, lena));
});

test('the user sets families, but not past the limit', async () => {
  const s = await sim(world([{ name: 'Anna', gender: 'woman' }, { name: 'Tom', gender: 'man' }, { name: 'Lena', age: 8 }])), id = (n: string) => by(s.world, n).id, room = s.world.places[0]!.id, god = (a: unknown) => intervene(s, Intervention.parse(a));
  await god({ type: 'person', person: id('Anna'), partner: { person: id('Tom'), as: 'engaged' } }); assert.equal(partnerOf(s.world, by(s.world, 'Tom'))?.name, 'Anna');
  await god({ type: 'person', person: id('Lena'), gender: 'woman', parents: [id('Tom'), id('Anna')] }); assert.deepEqual(by(s.world, 'Lena').parents, [id('Anna'), id('Tom')]);
  await god({ type: 'arrive', name: 'Ben', age: 2, role: 'Kleinkind', character: 'Lacht viel.', goal: 'Spielen.', secret: '', gender: 'man', parents: [id('Anna')], placeId: room }); assert.equal(kin(s.world, by(s.world, 'Ben'), by(s.world, 'Lena')), 'sibling');
  const step = s.step;
  for (const a of [{ type: 'person', person: id('Lena'), partner: { person: id('Tom'), as: 'couple' } }, { type: 'person', person: id('Anna'), parents: [id('Tom')] }]) await assert.rejects(god(a), code('family'));
  for (const a of [{ type: 'memory', person: id('Lena'), text: 'Du bist in Tom verliebt.' }, { type: 'person', person: id('Tom'), goal: 'Will Sex mit Lena.' }, { type: 'whisper', person: id('Tom'), text: 'Das Mädchen ist sexy.' }, { type: 'arrive', name: 'Kai', age: 15, role: 'Schüler', character: 'Hat Affären.', goal: 'x', secret: '', placeId: room }]) await assert.rejects(god(a), code('minors'));
  assert.equal(s.step, step, 'nothing of it stays'); assert.equal(s.world.people.length, 4); assert.ok(!('age' in Intervention.parse({ type: 'person', person: 'x', age: 30 })), 'nobody is made older');
  await god({ type: 'person', person: id('Anna'), partner: null }); assert.equal(by(s.world, 'Tom').partner, undefined);
});
