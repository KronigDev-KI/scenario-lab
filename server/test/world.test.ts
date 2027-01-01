import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allMoves, legalMoves, menu, moveId, perform } from '../src/actions.ts';
import { build } from '../src/build.ts';
import { apply, diff } from '../src/delta.ts';
import { advance, living } from '../src/world.ts';
import { applyEffects, arrive, situation } from '../src/mind.ts';
import { LANGUAGES, texts } from '../src/i18n/index.ts';
import { draft } from './fixture.ts';

const actions = (s: ReturnType<typeof legalMoves>) => (s.anyOf as { properties: { action: { const: string } } }[]).map((o) => moveId(o.properties.action.const) as string);

test('only possible moves are offered', () => {
  const w = build(draft(), 1), [mara] = w.people;
  let a = actions(legalMoves(w, mara!));
  assert.ok(a.includes('say') && a.includes('go') && a.includes('take') && a.includes('eat'));
  assert.ok(!a.includes('give') && !a.includes('drink') && !a.includes('sleep') && !a.includes('treat'));
  assert.ok(!JSON.stringify(legalMoves(w, mara!)).includes('Messer'), 'hidden things stay unknown');
  assert.ok(!actions(legalMoves(w, mara!, true)).includes('say'), 'a mute person does not talk');
  mara!.placeId = w.places[1]!.id;
  a = actions(legalMoves(w, mara!));
  assert.ok(!a.includes('say') && !a.includes('attack'));
});

test('the prompt names exactly the moves the grammar allows', () => {
  for (const language of LANGUAGES) {
    const w = build({ ...draft(), language }, 1), s = legalMoves(w, w.people[0]!), help = allMoves(texts(language), w);
    for (const code of menu(s).split(', ')) assert.ok(help.includes(`${code}: `), `${language}: ${code}`);
  }
});

test('every language offers the same texts', () => {
  const shape = (x: unknown): unknown => (Array.isArray(x) ? x.length : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, shape(v)]).sort()) : typeof x);
  for (const l of LANGUAGES) assert.deepEqual(shape(texts(l)), shape(texts('de')), l);
});

test('a world speaks only its own language', () => {
  const w = build({ ...draft(), language: 'en' }, 1), [mara, tom] = w.people;
  const events = [perform(w, mara!, { thought: 'Hm.', action: '03 take', item: 'Dose' }), perform(w, mara!, { thought: 'Hm.', action: 'say', words: '“Hello there.”', to: 'Tom' })].flatMap((r) => r.events.map((e) => e.text));
  assert.ok(events.includes('Mara takes Dose') && events.includes('Hello there.'));
  assert.ok(tom!.memories.some((m) => m.text === 'Mara said to you: “Hello there.”'));
  assert.match(situation(w, tom!).at(-1)!, /POSSIBLE NOW: 01 say/);
});

test('things never multiply, whoever moves them', () => {
  const w = build(draft(), 1), [mara, tom] = w.people;
  const total = () => w.items.filter((i) => i.name === 'Dose').reduce((a, i) => a + i.qty, 0);
  perform(w, mara!, { thought: '', action: 'take', item: 'Dose', amount: 20 });
  assert.equal(total(), 2);
  perform(w, tom!, { thought: '', action: 'take', item: 'Dose', amount: 1 });
  assert.equal(w.items.filter((i) => i.ownerId === tom!.id).length, 0);
  perform(w, mara!, { thought: '', action: 'give', item: 'Dose', amount: 1, to: 'Tom' });
  perform(w, mara!, { thought: '', action: 'hide', item: 'Dose', amount: 1 });
  assert.equal(total(), 2);
  assert.ok(!JSON.stringify(legalMoves(w, w.people[2]!)).includes('Dose'));
  mara!.needs.hunger = 80;
  perform(w, tom!, { thought: '', action: 'eat', item: 'Dose' });
  assert.equal(total(), 1);
});

test('nobody conjures more supplies out of a free action', () => {
  const w = build(draft(), 1), [mara] = w.people, room = w.places[0]!.id;
  applyEffects(w, [{ kind: 'item_new', name: 'Dosen (6)', qty: 3, type: 'food' }], room, mara!);
  assert.equal(w.items.length, 2);
  applyEffects(w, [{ kind: 'takes', name: 'Dose', qty: 9 }], room, mara!);
  assert.equal(w.items.find((i) => i.ownerId === mara!.id)?.qty, 2);
  applyEffects(w, [{ kind: 'item_new', name: 'Dosen', qty: 5, type: 'food' }], room, null);
  assert.equal(w.items.length, 3);
});

test('a whisper reaches only its target', () => {
  const w = build(draft(), 1), [mara, tom, lea] = w.people;
  perform(w, mara!, { thought: '', action: 'say', to: 'Tom', quiet: true, words: 'Ich habe das Messer.' });
  assert.ok(tom!.memories.some((m) => m.text.includes('Messer')));
  assert.ok(!lea!.memories.some((m) => m.text.includes('Messer')) && lea!.memories.length === 1);
});

test('without water people die, and only once', () => {
  const w = build(draft(), 1);
  const deaths = Array.from({ length: 12 }, () => advance(w, w.t + 720)).flat().filter((e) => e.kind === 'death');
  assert.equal(deaths.length, 3); assert.equal(living(w).length, 0);
  const safe = build({ ...draft(), rules: { ...draft().rules, needs: false } }, 1);
  advance(safe, 100 * 1440); assert.equal(living(safe).length, 3);
});

test('patches restore every state', () => {
  const w = build(draft(), 5); let copy: unknown = structuredClone(w);
  const moves = [{ action: 'take', item: 'Dose' }, { action: 'go', place: 'Gang' }, { action: 'attack', who: 'Lea', with: 'bloße Hände' }, { action: 'search', minutes: 60 }];
  for (const [i, m] of moves.entries()) {
    const before = structuredClone(w);
    advance(w, w.t + 30); perform(w, w.people[i % 3]!, { thought: 'hm', ...m });
    copy = apply(copy, JSON.parse(JSON.stringify(diff(before, w))));
    assert.deepEqual(copy, JSON.parse(JSON.stringify(w)));
  }
});

test('the prompt only grows at the end, so the model can reuse what it has read', () => {
  const w = build(draft(), 1), [mara, tom] = w.people;
  perform(w, tom!, { thought: 'Ich frage.', action: 'say', words: 'Ist da jemand?' });
  const first = situation(w, mara!);
  w.t += 5; perform(w, tom!, { thought: 'Noch einmal.', action: 'say', words: 'Hallo?' });
  const second = situation(w, mara!);
  assert.deepEqual(second.slice(0, first.length - 1), first.slice(0, -1));
  assert.equal(second.length, first.length + 1);
  for (let i = 0; i < 60; i++) { w.t += 5; perform(w, tom!, { thought: 'Weiter.', action: 'say', words: `Satz ${i}` }); situation(w, mara!); }
  assert.ok(situation(w, mara!).length < 50, 'the log is cut from time to time');
});

test('the pace decides how soon somebody answers', () => {
  const wait = (pace: 'detailed' | 'fast') => { const w = build(draft(), 1), [mara, tom] = w.people; w.rules.pace = pace; mara!.nextAt = 500; perform(w, tom!, { thought: '', action: 'say', words: 'Hör zu.', to: 'Mara' }); return mara!.nextAt; };
  assert.equal(wait('detailed'), 1);
  assert.equal(wait('fast'), 20);
});

test('stage directions are not spoken', () => {
  const w = build(draft(), 1), tom = w.people[1]!;
  const say = (words: string) => perform(w, tom, { thought: '', action: 'say', words }).events.filter((e) => e.kind === 'speech').map((e) => e.text);
  assert.deepEqual(say('(sagt nichts, schaut weg)'), []);
  assert.deepEqual(say('„Da hinten ist was. (zeigt hin)'), ['Da hinten ist was.']);
});

test('after something happened with somebody, a feeling has to follow', () => {
  const w = build(draft(), 1), [mara, tom] = w.people;
  const least = () => (legalMoves(w, mara!).anyOf as { properties: { feelings?: { minItems: number } } }[])[0]!.properties.feelings?.minItems;
  assert.equal(least(), 0);
  perform(w, tom!, { thought: '', action: 'say', words: 'Hau ab.', to: 'Mara' });
  assert.equal(least(), 1);
});

const moves = (w: ReturnType<typeof build>, i = 0) => menu(legalMoves(w, w.people[i]!)).split(', ').map(moveId);

test('the body has the last word', () => {
  const w = build(draft(), 1), mara = w.people[0]!;
  w.items.push({ id: 'x1', name: 'Flasche', kind: 'drink', qty: 1, ownerId: mara.id, placeId: null, hiddenBy: null });
  mara.needs.thirst = 90; mara.needs.fatigue = 99; assert.deepEqual(moves(w), ['drink']);
  mara.needs.thirst = 10; assert.deepEqual(moves(w), ['sleep']);
  mara.needs.fatigue = 50; assert.ok(moves(w).length > 4);
});

test('whoever finds a new place is there afterwards and others can follow', () => {
  const w = build(draft(), 1), [mara, tom] = w.people, from = tom!.placeId;
  const events = arrive(w, tom!, 'ein neuer Ort', { name: 'Flur', description: 'Dunkel und kalt.', ground: 'concrete', indoor: true });
  const flur = w.places.find((o) => o.name === 'Flur')!;
  assert.equal(tom!.placeId, flur.id); assert.equal(events[0]!.kind, 'move');
  assert.ok(w.places.find((o) => o.id === from)!.exits.includes(flur.id));
  assert.ok(moves(w).includes('go')); assert.equal(mara!.placeId, from);
});
