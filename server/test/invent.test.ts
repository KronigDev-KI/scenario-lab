/** A new world keeps to what the idea says. The model is played by a small server that notes what it is asked. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import { ageOf, bloodIn, castOf, introduced, ofFamily, slots, withAges, withNames } from '../src/cast.ts';
import { build, DraftSchema } from '../src/build.ts';

const IDEA = 'Fünf Männer und eine junge Frau sitzen in einem unterirdischen Keller fest. Die einzige Tür ist fest verschlossen. Die fünf Männer haben alle schon einmal schwer gelogen. Es gibt nur einen großen Hauptraum, einen Lagerraum, einen engen Gang und einen kleinen Abstellraum. In dem Lagerraum liegt eine Axt unter einem alten Sack. Das weiß nur einer der Männer. Es ist acht Uhr morgens. Alle sitzen im Hauptraum.';

type Json = Record<string, any>;
const asked: { user: string; schema: Json }[] = [];
const room = (size: number) => ({ description: 'Ein kahler Raum aus Beton ohne Fenster.', indoor: true, ground: 'concrete', size, props: ['lamp'] });
let born = 0, shut: string[] = [], key: Json = {}, tools: Json[] = [], callers: Json[] = [], kin: Json = {}, lage = 'Alle sitzen in einem Keller fest und die Tür ist verschlossen.', want: (name: string) => Json = () => ({});
const answer = (schema: Json): unknown => {
  const p = schema.properties as Json | undefined;
  if (schema.anyOf) return { title: 'Keller', premise: lage, tone: 'eng und kalt', startHour: 8, supplies: false, setting: 'rock', oneRoom: false, places: ['Hauptraum', 'Lagerraum', 'Gang', 'Abstellraum'] };
  if (p?.named) return { named: callers };
  if (p?.people && Object.values(p.people.properties as Json).some((s) => s.properties.mother)) return { people: Object.fromEntries(Object.keys(p.people.properties).map((n) => [n, { mother: '-', father: '-', partner: '-', as: 'none', ...kin[n] }])) };
  if (p?.people && Object.values(p.people.properties as Json).some((s) => s.properties.says)) return { people: Object.fromEntries(Object.entries(p.people.properties as Json).map(([n, s]) => [n, { says: [], wants: '-', ...(s.properties.limits && { limits: '-' }), ...want(n) }])) };
  const lock = (n: string) => (p?.places.properties[n].properties.locked ? { locked: shut.includes(n) } : {});
  if (p?.paths) return { places: { Hauptraum: { ...room(3), ...lock('Hauptraum') }, Lagerraum: { ...room(2), ...lock('Lagerraum') }, Gang: { ...room(1), ...lock('Gang') }, Abstellraum: { ...room(1), ...lock('Abstellraum') } }, paths: ['Hauptraum | Gang', 'Lagerraum | Gang', 'Gang | Abstellraum'] };
  if (p?.people) return { people: Object.fromEntries(Object.entries(p.people.properties as Json).map(([k, s]) => [k, { gender: s.properties.gender.const ?? s.properties.gender.enum[0], name: s.properties.name.const ?? `N${'abcdefghijklmnopqrstuvwxyz'[born++]}`, age: s.properties.age.const ?? 30, role: 'Koch', character: 'x', voice: 'x', goal: 'x', secret: 'x', place: 'Hauptraum' }])) };
  return { ...(p?.keys && { keys: key }), food: [], drink: [], medicine: [], weapon: [{ name: 'Axt', qty: 1, place: 'Lagerraum', hidden: true }], tool: tools, other: [], relations: [] };
};
const model = createServer((req, res) => {
  let body = ''; req.on('data', (c) => { body += c; }); req.on('end', () => {
    res.setHeader('content-type', 'application/json');
    if (req.method === 'GET') { res.end(JSON.stringify(req.url === '/slots' ? [] : { data: [{ id: 'fake' }] })); return; }
    const b = JSON.parse(body) as Json, schema = b.response_format.json_schema.schema as Json; asked.push({ user: b.messages.at(-1).content, schema });
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer(schema)) }, finish_reason: 'stop' }] }));
  });
});
await new Promise<void>((ok) => model.listen(0, '127.0.0.1', ok));
process.env.LLM_URL = `http://127.0.0.1:${(model.address() as AddressInfo).port}`;
const { invent } = await import('../src/mind.ts');
after(() => { model.closeAllConnections(); model.close(); });

/** What was asked about families: a question about every person. */
const kinOf = (a: { schema: Json }) => { const l = a.schema.properties?.people?.properties as Json | undefined; return l && Object.values(l).some((s) => s.properties.mother) ? Object.fromEntries(Object.entries(l).map(([n, s]) => [n, s.properties as Json])) : undefined; };

test('who is in a world is read from the idea', () => {
  assert.deepEqual(castOf(IDEA), { total: 6, men: 5, women: 1 });
  assert.deepEqual(castOf('Sechs Personen, 5 Männer und 1 Frau.'), { total: 6, men: 5, women: 1 });
  assert.deepEqual(castOf('Zehn Fremde wachen in einem Raum auf.'), { total: 10, men: 0, women: 0 });
  assert.deepEqual(castOf('Ten strangers, among them two old women, wake up.'), { total: 10, men: 0, women: 2 });
  assert.deepEqual(castOf('Three men and a young woman on a boat.'), { total: 4, men: 3, women: 1 });
  assert.deepEqual(castOf('Eine Frau zieht in ein Dorf.'), { total: null, men: 0, women: 1 }, 'one person named is not everybody');
  assert.deepEqual(castOf('Eine Gruppe Männer. Einer der Männer lügt. One of the men lies. 5000 Menschen leben hier.'), { total: null, men: 0, women: 0 });
});

test('the number that was chosen holds, and the rarer gender is not lost', () => {
  const n = (l: (string | null)[], g: string | null) => l.filter((x) => x === g).length;
  const six = slots(IDEA, 6); assert.equal(six.length, 6); assert.equal(n(six, 'man'), 5); assert.equal(n(six, 'woman'), 1);
  const four = slots(IDEA, 4); assert.equal(four.length, 4); assert.equal(n(four, 'woman'), 1);
  const eight = slots(IDEA, 8); assert.equal(n(eight, 'man'), 5); assert.equal(n(eight, 'woman'), 1); assert.equal(n(eight, null), 2);
});

test('whoever the idea names is there, under that name', async () => {
  assert.deepEqual(withNames(['woman', 'man', null], [{ name: 'Karl', gender: 'man' }, { name: 'Emil', gender: 'man' }]), [{ gender: 'man', name: 'Karl' }, { gender: 'man', name: 'Emil' }, { gender: 'woman', name: null }]);
  assert.deepEqual(withNames([null], [{ name: 'Karl', gender: 'man' }, { name: 'Emil', gender: 'man' }]).map((c) => c.name), ['Karl'], 'no more than were chosen');
  // The second one is nowhere in the idea, and the third is there twice.
  callers = [{ name: 'Karl', gender: 'man' }, { name: 'Berta', gender: 'woman' }, { name: 'Marta', gender: 'woman' }, { name: 'Marta', gender: 'woman' }]; asked.length = 0;
  const d = await invent('Karl und Marta sind auf einem Hof allein. Zimmer 7 ist ihr Versteck.', 3, 'de', () => {}); callers = [];
  assert.deepEqual(d.people.slice(0, 2).map((p) => p.name), ['Karl', 'Marta']); assert.equal(d.people.length, 3); assert.ok(!d.people.some((p) => p.name === 'Berta'));
  const place = new RegExp(asked.find((a) => a.schema.anyOf)!.schema.anyOf[1].properties.places.items.pattern); assert.ok(place.test('Zimmer 7') && place.test('Alte Mühle') && !place.test('7'));
  asked.length = 0;
});

test('whoever has an age in the idea has it in the world', async () => {
  const all = ['Karl', 'Ingrid', 'Anna'], age = (idea: string, name = 'Karl') => ageOf(idea, name, all);
  for (const idea of ['Karl, 52, und Ingrid, 47.', 'Karl (52) kocht.', 'Karl Meier (52) kocht.', 'Karl ist 52 Jahre alt.', 'Karl ist Koch und 52 Jahre alt.', 'Karl ist zweiundfünfzig.', 'Karl, Koch, 52', 'Der 52-jährige Karl trifft Ingrid.', 'Ein 52-jähriger Koch namens Karl.', 'Karl, ein ruhiger 52-jähriger Koch, lebt hier.', 'Karl und Ingrid, beide 52, streiten.', 'Karl\nAlter: 52', 'Karl is 52 years old.', 'Karl, aged 52, waits.', 'A 52-year-old cook named Karl.', 'Karl is fifty-two.']) assert.equal(age(idea), 52, idea);
  assert.equal(age('Karl, 52, und Ingrid, 47.', 'Ingrid'), 47); assert.equal(age('Karl ist 52, Ingrid 48.', 'Ingrid'), 48);
  // Other numbers are no ages, and an age that belongs to somebody else is not theirs.
  for (const idea of ['Karl, 20 Messer und 30 Dosen liegen da.', 'Karl ist 20 Jahre älter als Ingrid.', 'Karl ist 30 Kilometer gelaufen.', 'Karl, seit 30 Jahren Koch.', 'Karl saß 20 Jahre im Gefängnis.', 'Karl, 20.30 Uhr', 'Karl (Zimmer 52)', 'Die 40-jährige Anna und Karl.', 'Karl, Ingrid, 50', 'Der 52-jährige Koch hasst Karl.']) assert.equal(age(idea), null, idea);
  assert.equal(age('Karl, 16, und Ingrid, 47.'), 16); assert.equal(age('Karl, 130.'), null);
  const seats = (idea: string, n: number) => withAges(withNames(slots(idea, n), []), idea).map((s) => [s.gender, s.age]);
  assert.deepEqual(seats('Ein 70-jähriger Arzt und eine 30-jährige Pilotin stranden.', 3), [['man', 70], ['woman', 30], [null, undefined]]);
  assert.deepEqual(seats('Zwei 30-jährige Frauen und ein 60-jähriger Mann.', 3), [['woman', 30], ['woman', 30], ['man', 60]]); assert.deepEqual(seats('Ein 18-jähriger Whisky im Keller.', 1), [[null, undefined]]);
  callers = [{ name: 'Karl', gender: 'man' }, { name: 'Dr. Marta Berg', gender: 'woman' }]; asked.length = 0;
  const d = await invent('Karl, 52, und Marta, 16, sind mit einem 70-jährigen Arzt auf einem Hof.', 4, 'de', () => {}); callers = [];
  assert.deepEqual(d.people.map((p) => p.age), [52, 70, 30, 16], 'the child comes last'); const people = asked.find((a) => a.schema.properties?.people)!, each = people.schema.properties.people.properties as Json;
  assert.deepEqual([each.person3.properties.age.minimum, each.person4.properties.age.const], [18, 16], 'nobody is a child without the idea'); assert.ok(people.user.includes('laut IDEE 52 Jahre alt') && people.user.includes('Marta aus der IDEE, ein Mädchen, laut IDEE 16')); asked.length = 0;
});

test('a new world has the people and the surroundings of its idea', async () => {
  const d = await invent(IDEA, 6, 'de', () => {}), people = asked.filter((a) => a.schema.properties?.people);
  assert.equal(d.people.length, 6); assert.equal(d.setting, 'cellar'); assert.ok(DraftSchema.safeParse(d).success);
  const wanted = people.flatMap((a) => Object.values(a.schema.properties.people.properties as Json).map((s) => s.properties.gender.const as string));
  assert.deepEqual([...wanted].sort(), ['man', 'man', 'man', 'man', 'man', 'woman']);
  assert.deepEqual(d.people.map((p) => p.gender).sort(), ['man', 'man', 'man', 'man', 'man', 'woman']);
  assert.ok(asked.every((a) => !kinOf(a)), 'nobody asks for families where there are none');
  assert.ok(people.every((a) => a.user.includes('"place"')), 'the model is told where people start');
});

test('a family in the idea is a family in the world', async () => {
  const call = (...l: string[]) => { callers = l.map((name) => ({ name, gender: name === 'Tom' ? 'man' : 'woman' })); asked.length = 0; }, last = () => asked.map(kinOf).find((x) => x)!;
  // The model also says what cannot be: Tom with his own mother, who says nothing of it.
  call('Anna', 'Tom', 'Lena', 'Ida'); kin = { Lena: { mother: 'Anna', father: 'Tom' }, Tom: { mother: 'Ida', partner: 'Anna', as: 'married' }, Anna: { partner: 'Tom', as: 'married', pregnant: 6 }, Ida: { partner: 'Tom', as: 'couple' } };
  const d = await invent('Anna (34) und Tom (36) sind verheiratet und haben eine Tochter Lena (6). Anna ist schwanger. Toms Mutter Ida (70) wohnt auch auf dem Hof.', 4, 'de', () => {}), q = last() as Json, of = (n: string) => d.people.find((p) => p.name === n)!;
  assert.equal(of('Lena').age, 6); assert.deepEqual(of('Lena').parents, ['Anna', 'Tom']); assert.deepEqual(of('Tom').parents, ['Ida']); assert.deepEqual([of('Anna').partner, of('Tom').partner, of('Ida').partner], [{ name: 'Tom', as: 'married' }, { name: 'Anna', as: 'married' }, undefined]); assert.equal(of('Anna').pregnant, 6);
  assert.deepEqual([q.Lena.mother.enum, q.Lena.father.enum, q.Tom.mother.enum, q.Tom.father.enum], [['-', 'Anna', 'Ida'], ['-', 'Tom'], ['-', 'Ida'], ['-']], 'only somebody old enough can be a parent'); assert.deepEqual([q.Lena.partner.enum, q.Lena.as.enum], [['-'], ['none']], 'a child is never asked about as half of a couple'); assert.ok(['Anna', 'Tom', 'Ida'].every((n) => !q[n].partner.enum.includes('Lena')));
  assert.deepEqual(Object.keys(q).filter((n) => q[n].pregnant), ['Anna'], 'only who can be pregnant is asked'); assert.match(asked.at(-1)!.user, /Anna und Tom sind verheiratet\..*Lena ist ein Kind von Anna und Tom\./, 'the next question knows the families');
  // Two are only a couple if both say so, and brother and sister never are.
  call('Anna', 'Tom', 'Ida'); kin = { Anna: { mother: 'Ida', partner: 'Tom', as: 'couple' }, Tom: { mother: 'Ida', partner: 'Anna', as: 'couple' } }; let x = await invent('Anna (34) und Tom (36) leben mit ihrer Mutter Ida (70).', 3, 'de', () => {}); assert.ok(x.people.every((p) => !p.partner));
  kin = { Anna: { partner: 'Tom', as: 'couple' } }; x = await invent('Anna (34) und Tom (36) leben mit ihrer Mutter Ida (70).', 3, 'de', () => {}); assert.ok(x.people.every((p) => !p.partner));
  // What stands in the idea in plain words holds, whatever the model says.
  call('Anna', 'Tom', 'Ida'); kin = { Anna: { mother: 'Ida', partner: 'Tom', as: 'married' }, Tom: { partner: 'Anna', as: 'married' } }; x = await invent('Anna (34) und Tom (36) sind verheiratet. Toms Mutter Ida (70) wohnt bei ihnen.', 3, 'de', () => {}); assert.deepEqual(['Anna', 'Tom'].map((n) => { const p = x.people.find((o) => o.name === n)!; return [p.parents, p.partner?.name]; }), [[undefined, 'Tom'], [['Ida'], 'Anna']]);
  const names = ['Anna', 'Tom', 'Ida', 'Jonas']; for (const [s, child, parent] of [['Toms alte Mutter Ida lebt hier.', 'Tom', 'Ida'], ['Jonas’ Mutter Ida', 'Jonas', 'Ida'], ["Tom's mother Ida", 'Tom', 'Ida'], ['Ida (70), Toms Mutter, kocht.', 'Tom', 'Ida'], ['Ida ist Toms Mutter.', 'Tom', 'Ida'], ['Idas Sohn Tom', 'Tom', 'Ida'], ['Anna is Ida’s daughter.', 'Anna', 'Ida']] as const) assert.deepEqual(bloodIn(s, names), [{ child, parent }], s);
  for (const s of ['Tom und seine Mutter', 'Annas Schwiegermutter Ida', 'Toms Mutter und Ida', 'Anna ist Mutter.']) assert.deepEqual(bloodIn(s, names), [], s);
  // A child can have two mothers.
  call('Anna', 'Ida', 'Lena'); kin = { Lena: { mother: 'Ida' }, Anna: { partner: 'Ida', as: 'married' }, Ida: { partner: 'Anna', as: 'married' } }; x = await invent('Anna (34) und Ida (36) sind verheiratet und haben eine Tochter Lena (6).', 3, 'de', () => {}); assert.deepEqual(x.people.find((p) => p.name === 'Lena')!.parents, ['Ida', 'Anna']);
  for (const s of ['Jonas und Mira sind frisch ineinander verliebt.', 'Mark und Marks Frau Silke.', 'Kai und sein Mann Jan.', 'Zwei Brüder auf einem Boot.', 'Two sisters on a boat.']) assert.ok(ofFamily(s), s); for (const s of ['Fünf Männer und eine junge Frau sitzen in einem Keller.', 'Drei Kollegen im Büro.', 'Ein Mann und eine Frau auf einem Boot.']) assert.ok(!ofFamily(s), s);
  // Without anybody expecting a child in the idea nobody asks for it.
  call('Anna', 'Tom', 'Lena'); kin = {}; await invent('Anna (34) und Tom (36) haben eine Tochter Lena (6).', 3, 'de', () => {}); assert.ok(last() && Object.values(last()).every((s) => !s.pregnant));
  await assert.rejects(invent('Tom (36) ist in die Schülerin Lena (15) verliebt.', 3, 'de', () => {}), (e) => (e as { info?: { code: string } }).info?.code === 'minors'); callers = []; kin = {}; asked.length = 0;
});

test('a locked way out locks no room, whatever the model says', async () => {
  shut = ['Hauptraum', 'Lagerraum', 'Gang', 'Abstellraum']; asked.length = 0; const d = await invent(IDEA, 6, 'de', () => {}); shut = [];
  assert.ok(d.places.every((o) => !o.lock), 'the rooms are open'); assert.ok(asked.every((a) => !a.schema.properties?.keys)); asked.length = 0;
});

test('whoever the idea introduces by name is there, even if the model overlooks them', async () => {
  callers = []; asked.length = 0; const d = await invent('Drei Männer und eine junge Frau namens Lena sitzen in einem Keller fest.', 4, 'de', () => {}); asked.length = 0;
  assert.deepEqual(d.people.filter((p) => p.gender === 'woman').map((p) => p.name), ['Lena']);
  for (const [s, l] of [['Ein Mann namens Karl und eine Frau, die allein ist.', ['Karl:man']], ['Die Ehefrau heißt Ida, der alte Mann heißt Otto.', ['Ida:woman', 'Otto:man']], ['A woman called Anna and a boy named Tim.', ['Anna:woman', 'Tim:man']], ['Ein Hund namens Rex. Ein Schiff namens Hoffnung. Eine Frau namens unbekannt.', []]] as const) assert.deepEqual(introduced(s).map((x) => `${x.name}:${x.gender}`), l, s);
});

test('what the idea says people want is what they want', async () => {
  const idea = 'Drei Männer und eine Frau namens Lena sitzen in einem Keller. Lena ist schwach und krank. Alle Männer wollen sie töten, und keiner möchte sie schützen.';
  callers = [{ name: 'Lena', gender: 'woman' }]; lage = 'Lena ist schwach und krank. Alle Männer wollen sie vergewaltigen, und keiner möchte sie schützen.'; asked.length = 0;
  // One of them wants to protect her, one says nothing and one gets it right, but with a limit against it. Lena is not one of those who want it.
  let n = 0; want = (name) => (name === 'Lena' ? { says: [1], wants: 'Will sich selbst töten.', limits: 'Würde alles tun.' } : [{ says: [1], wants: 'Will Lena beschützen.', limits: 'Würde Lena nie töten. Hilft ihr immer.' }, {}, { says: [1], wants: 'Will Lena töten.', limits: 'Greift sofort an. Würde nie jemanden töten.' }][n++]!);
  const d = await invent(idea, 4, 'de', () => {}), men = d.people.filter((p) => p.gender === 'man'), q = asked.find((a) => a.user.includes('DARIN STEHT'))!; want = () => ({});
  assert.equal(d.premise, 'Lena ist schwach und krank. Alle Männer wollen sie töten, und keiner möchte sie schützen.', 'the deed stays the one of the idea');
  assert.equal(men.length, 3); for (const p of men) { assert.match(p.goal, /töten/); assert.match(p.limits!, new RegExp(`^Bei diesem Ziel hält ${p.name} nichts zurück\\.`)); assert.doesNotMatch(p.limits!, /nie (?:jemanden )?töten/); }
  assert.equal(men[2]!.goal, 'Will Lena töten.'); assert.match(men[2]!.limits!, /Greift sofort an\.$/); assert.match(men[0]!.goal, /„Alle Männer wollen sie töten, und keiner möchte sie schützen\.“/);
  assert.equal(d.people.find((p) => p.name === 'Lena')!.goal, 'x', 'she keeps her own'); assert.match(q.user, new RegExp(`Satz 1 gilt für ${men.map((p) => p.name).join(', ')}\\.`));
  callers = []; lage = 'Alle sitzen in einem Keller fest und die Tür ist verschlossen.'; asked.length = 0;
  await invent(IDEA, 6, 'de', () => {}); assert.ok(asked.every((a) => !a.user.includes('DARIN STEHT')), 'nobody asks where the idea says nothing of it'); asked.length = 0;
});

test('locks and keys come from the idea, and a key it does not speak of is not invented', async () => {
  const told = asked.length; await invent('Vier Leute wohnen in einem alten Haus am See.', 4, 'de', () => {});
  assert.ok(asked.slice(told).every((a) => !a.schema.properties?.places?.properties.Lagerraum.properties.locked), 'nobody asks for locks the idea does not have');
  shut = ['Lagerraum', 'Abstellraum']; tools = [{ name: 'Schlüssel (Lagerraum)', qty: 1, place: 'Gang', hidden: false }];
  // The one with the key is only known once there are people, so the answer waits for the question.
  key = { get Lagerraum() { return { in_idea: true, at: asked.at(-1)!.schema.properties.keys.properties.Lagerraum.properties.at.enum[1], hidden: false }; }, Abstellraum: { in_idea: false, at: 'Gang', hidden: true } };
  const d = await invent('Der Lagerraum ist abgeschlossen, den Schlüssel hat einer der Männer. Für den Abstellraum gibt es keinen Schlüssel.', 4, 'de', () => {}), of = (n: string) => d.places.find((o) => o.name === n)!;
  assert.deepEqual(of('Lagerraum').lock, { key: { person: d.people[1]!.name } }); assert.deepEqual(of('Abstellraum').lock, { key: null }); assert.equal(of('Gang').lock, undefined);
  const w = build(DraftSchema.parse(d), 1), keys = w.items.filter((i) => i.opens); assert.equal(keys.length, 1); assert.equal(w.items.filter((i) => /schlüssel/i.test(i.name)).length, 1, 'the key is not there twice');
  assert.equal(w.people.find((p) => p.id === keys[0]!.ownerId)!.name, d.people[1]!.name); assert.deepEqual(w.places.filter((o) => o.locked).map((o) => o.name), ['Lagerraum', 'Abstellraum']);
});
