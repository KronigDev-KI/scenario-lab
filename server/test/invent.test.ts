/** A new world keeps to what the idea says. The model is played by a small server that notes what it is asked. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import { castOf, slots } from '../src/cast.ts';
import { DraftSchema } from '../src/build.ts';

const IDEA = 'Fünf Männer und eine junge Frau sitzen in einem unterirdischen Keller fest. Die einzige Tür ist fest verschlossen. Die fünf Männer haben alle schon einmal schwer gelogen. Es gibt nur einen großen Hauptraum, einen Lagerraum, einen engen Gang und einen kleinen Abstellraum. In dem Lagerraum liegt eine Axt unter einem alten Sack. Das weiß nur einer der Männer. Es ist acht Uhr morgens. Alle sitzen im Hauptraum.';

type Json = Record<string, any>;
const asked: { user: string; schema: Json }[] = [];
const room = (size: number) => ({ description: 'Ein kahler Raum aus Beton ohne Fenster.', indoor: true, ground: 'concrete', size, props: ['lamp'] });
let born = 0;
const answer = (schema: Json): unknown => {
  const p = schema.properties as Json | undefined;
  if (schema.anyOf) return { title: 'Keller', premise: 'Alle sitzen in einem Keller fest und die Tür ist verschlossen.', tone: 'eng und kalt', startHour: 8, supplies: false, setting: 'rock', oneRoom: false, places: ['Hauptraum', 'Lagerraum', 'Gang', 'Abstellraum'] };
  if (p?.paths) return { places: { Hauptraum: room(3), Lagerraum: room(2), Gang: room(1), Abstellraum: room(1) }, paths: ['Hauptraum | Gang', 'Lagerraum | Gang', 'Gang | Abstellraum'] };
  if (p?.people) return { people: Object.fromEntries(Object.entries(p.people.properties as Json).map(([k, s]) => [k, { gender: s.properties.gender.const ?? s.properties.gender.enum[0], name: `N${'abcdefghijklmnopqrst'[born++]}`, age: 30, role: 'Koch', character: 'x', voice: 'x', goal: 'x', secret: 'x', place: 'Hauptraum' }])) };
  return { food: [], drink: [], medicine: [], weapon: [{ name: 'Axt', qty: 1, place: 'Lagerraum', hidden: true }], tool: [], other: [], relations: [] };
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

test('a new world has the people and the surroundings of its idea', async () => {
  const d = await invent(IDEA, 6, 'de', () => {}), people = asked.filter((a) => a.schema.properties?.people);
  assert.equal(d.people.length, 6); assert.equal(d.setting, 'cellar'); assert.ok(DraftSchema.safeParse(d).success);
  const wanted = people.flatMap((a) => Object.values(a.schema.properties.people.properties as Json).map((s) => s.properties.gender.const as string));
  assert.deepEqual([...wanted].sort(), ['man', 'man', 'man', 'man', 'man', 'woman']);
  assert.ok(d.people.every((p) => !('gender' in p)), 'the draft keeps its shape');
  assert.ok(people.every((a) => a.user.includes('"place"')), 'the model is told where people start');
});
