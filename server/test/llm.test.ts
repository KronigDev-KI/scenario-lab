import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { fakeModel } from './model.ts';

const shared = await fakeModel({ slots: 14 });
process.env.LLM_URL = shared.url;
const { ask, askFor, ModelGone, serverAt, umlauts } = await import('../src/llm.ts');
after(() => shared.close());

const think = (world: number, who: string, url: string | null = null) => askFor(world, url, () => ask({ system: 's', user: `${world}/${who}`, schema: {}, seat: who }));
/** One round of everybody, and the place each of them was given. */
const round = async (m: typeof shared, worlds: [number, number][], url: string | null = null) => {
  const from = m.asked.length;
  await Promise.all(worlds.flatMap(([world, people]) => Array.from({ length: people }, (_, i) => think(world, `p${i}`, url))));
  return Object.fromEntries(m.asked.slice(from).map((a) => [a.messages[1]!.content, a.id_slot!]));
};
const crowd = (places: Record<string, number>) => Object.values(Object.groupBy(Object.entries(places), ([, p]) => p)).map((x) => x!.length);

test('people of different worlds do not push each other out of the cache', async () => {
  const first = await round(shared, [[1, 6], [2, 6]]);
  assert.equal(new Set(Object.values(first)).size, 12, 'everybody has a place of their own');
  assert.ok(Object.values(first).every((p) => p < 12), 'the last two stay free for everything else');
  assert.deepEqual(await round(shared, [[2, 6], [1, 6]]), first, 'and keeps it');
  const from = shared.asked.length;
  await Promise.all([1, 2].map((world) => askFor(world, null, () => ask({ system: 's', user: 'chapter', schema: {} }))));
  assert.deepEqual(shared.asked.slice(from).map((a) => a.id_slot).sort(), [12, 13]);
});

test('with more people than places only some of them share', async () => {
  const m = await fakeModel({ slots: 14 }), first = await round(m, [[1, 8], [2, 8]], m.url);
  assert.deepEqual(crowd(first).sort(), [1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2]);
  assert.deepEqual(await round(m, [[1, 8], [2, 8]], m.url), first, 'the others keep their cache round after round');
  m.close();
});

test('whoever is away for long makes room, and comes back to a free place', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const m = await fakeModel({ slots: 10 });
  await round(m, [[1, 8]], m.url);
  t.mock.timers.tick(11 * 60_000);
  assert.deepEqual(crowd(await round(m, [[2, 8]], m.url)), Array(8).fill(1));
  t.mock.timers.tick(11 * 60_000);
  assert.deepEqual(crowd(await round(m, [[1, 8]], m.url)), Array(8).fill(1));
  // Another model with fewer places.
  m.state.slots = 6; t.mock.timers.tick(31_000);
  const fewer = await round(m, [[1, 4]], m.url);
  assert.ok(Object.values(fewer).every((p) => p < 4)); assert.equal(new Set(Object.values(fewer)).size, 4);
  m.close();
});

test('a world with its own model neither waits for the shared one nor stops with it', async () => {
  const own = await fakeModel({ slots: 14, delay: 40 }), before = shared.asked.length;
  await Promise.all([round(own, [[7, 10]], `${own.url}/`), round(shared, [[8, 6]])]);
  assert.equal(own.asked.length, 10); assert.equal(shared.asked.length, before + 6);
  assert.ok(own.asked.every((a) => a.messages[1]!.content.startsWith('7/')));
  assert.equal(own.state.most, 6, 'every server has a queue of its own');
  assert.equal(serverAt(own.url), serverAt(`${own.url}/v1/`), 'one address, one server');
  own.close();
  await assert.rejects(think(7, 'p0', own.url), ModelGone);
  assert.deepEqual(await think(8, 'p0'), { ok: true });
});

test('whoever gives up does not wait, wherever they are', async () => {
  const slow = await fakeModel({ slots: 14, delay: 1500 }), starting = await fakeModel({ hang: true });
  const busy = Promise.all(Array.from({ length: 6 }, (_, i) => think(1, `p${i}`, slow.url)));
  await new Promise((r) => setTimeout(r, 100));
  const stop = new AbortController(), quit = (url: string) => askFor(2, url, () => ask({ system: 's', user: 'u', schema: {}, seat: 'p1', signal: stop.signal }));
  const waiting = [quit(slow.url), quit(starting.url)].map((p) => assert.rejects(p, { name: 'AbortError' }));
  await new Promise((r) => setTimeout(r, 100)); assert.equal(serverAt(slow.url).stats.waiting, 1);
  const from = Date.now(); stop.abort(); await Promise.all(waiting);
  assert.ok(Date.now() - from < 500, `${Date.now() - from} ms`); assert.equal(serverAt(slow.url).stats.waiting, 0);
  await busy; assert.equal(slow.asked.length, 6); assert.equal(serverAt(slow.url).stats.active, 0);
  for (const m of [slow, starting]) m.close();
});

test('worlds that share a model leave it alone once somebody has stopped it, until one is started again', async () => {
  const model = await fakeModel(), question = { system: 's', user: 'u', schema: {} }, since = Date.now(), from = (world: number, at = since) => askFor(world, model.url, () => ask(question), at);
  await from(1); model.close(); await assert.rejects(from(1), ModelGone);
  await new Promise((r) => setTimeout(r, 5));
  await assert.rejects(from(2), ModelGone, 'another one that ran at that moment');
  await assert.rejects(from(2, Date.now()), (e: Error) => !(e instanceof ModelGone), 'somebody wants it now, so it is asked');
});

test('nobody thinks before answering unless asked to, whatever the model', async () => {
  const model = await fakeModel(), put = (think?: number) => askFor(1, model.url, () => ask({ system: 's', user: 'u', schema: {}, maxTokens: 100, ...(think && { think }) }));
  await put(); await put(400); const [off, on] = model.asked as any[];
  // Mistral knows no switch in its template, so the budget says it as well.
  assert.deepEqual([off.max_tokens, off.reasoning_budget_tokens, off.chat_template_kwargs.enable_thinking], [100, 0, false]);
  assert.deepEqual([on.max_tokens, on.reasoning_budget_tokens, on.chat_template_kwargs.enable_thinking], [500, 400, true], 'what it thinks does not count as its answer');
  model.close();
});

test('a German text spelt without umlauts gets them back, and nothing else changes', () => {
  assert.equal(umlauts('Er hat den Schluessel fuer Zimmer 7 aus dem Brett genommen, und die Gaeste hoeren es spaeter.'), 'Er hat den Schlüssel für Zimmer 7 aus dem Brett genommen, und die Gäste hören es später.');
  assert.equal(umlauts('Er war zuerst beim Bauer, fuer eine neue Mauer, mit aktuell teurem Feuerholz aus der Quelle.'), 'Er war zuerst beim Bauer, für eine neue Mauer, mit aktuell teurem Feuerholz aus der Quelle.');
  for (const s of ['Eine neue Mauer aus teurem Stein, aktuell zuerst beim Bauern gesehen, mit Feuer.', 'The blue poet does not value true shoes, and the queen argues with Michael.', 'Schluessel']) assert.equal(umlauts(s), s);
});
