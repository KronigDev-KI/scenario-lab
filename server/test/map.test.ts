import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from '../src/build.ts';
import { diff } from '../src/delta.ts';
import { Store } from '../src/db.ts';
import { furnish, gates, layout, sensible, settingOf, touching } from '../src/map.ts';
import { addPlace } from '../src/mind.ts';
import type { World } from '../src/world.ts';
import { draft } from './fixture.ts';

const count = (l: string[], x: string) => l.filter((p) => p === x).length;
const overlap = (w: World) => w.places.some((a, i) => w.places.slice(i + 1).some((b) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01));

test('what a description names stands in the place', () => {
  const bunker = furnish(['table'], 'A bare concrete room. Two steel doors sit flush in opposite walls. A pile of cans rests on a metal table.', true);
  assert.equal(count(bunker, 'door'), 2); assert.equal(count(bunker, 'table'), 1);
  const raum = furnish([], 'Ein kahler Raum ohne Fenster. Zwei Stahltüren sind verschlossen, es gibt keine Möbel und kein Bett.', true);
  assert.equal(count(raum, 'door'), 2); assert.equal(count(raum, 'window'), 0); assert.equal(count(raum, 'bed'), 0);
  const jungle = furnish(['tree'], 'Dichter Wald beginnt direkt hinter dem Strand.', false);
  assert.ok(count(jungle, 'tree') >= 3);
  const wreck = furnish([], 'Ein Stück des Flugzeugrumpfs ragt aus dem Sand.', false);
  assert.equal(count(wreck, 'wreck'), 1);
  assert.deepEqual(sensible(furnish([], 'Eine große Wanne steht unter dem Fenster.', true), 'Badezimmer').sort(), ['bathtub', 'sink', 'toilet', 'window']);
  assert.deepEqual(furnish([], 'Ein schmaler Schrank mit Türen steht an der Wand.', true), ['wardrobe']); assert.ok(furnish([], 'Ein Schrank steht neben zwei Türen.', true).includes('door'));
  assert.ok(furnish([], 'bäume felsen gräber büsche schilf palmen', false).length <= 14);
  assert.equal(furnish([], 'Der Blick geht auf einen Wald.', true).includes('tree'), false, 'no forest inside a house');
});

test('a slip of the model does not fill a room', () => {
  assert.deepEqual(sensible(['sofa', 'sofa', 'sofa', 'sofa', 'table', 'chair', 'chair', 'chair']), ['sofa', 'sofa', 'table', 'chair', 'chair', 'chair']);
  const kitchen = sensible(['car', 'bed', 'table', 'debris'], 'Küche');
  assert.deepEqual([...kitchen].sort(), ['shelf', 'sink', 'stove', 'table']);
  assert.ok(!sensible(['car', 'boat', 'table'], 'Raum').includes('car')); assert.deepEqual(sensible(['car', 'tree'], 'Einfahrt', false), ['car', 'tree']);
  assert.equal(count(furnish(sensible([], 'Schlafzimmer'), 'Hier stehen acht Betten in einer Reihe.', true), 'bed'), 8);
});

test('houses of a village stand apart, rooms of a house do not', () => {
  const at = (id: string, name: string, exits: string[]) => ({ id, name, exits, indoor: true, ground: 'wood' as const, x: 0, y: 0, w: 5, h: 4 });
  const village = [at('a', 'Gasthaus', ['b']), at('b', 'Dorfkirche', ['a'])]; layout(village); assert.ok(!touching(village[0]!, village[1]!));
  const home = [at('a', 'Flur', ['b']), at('b', 'Küche', ['a'])]; layout(home); assert.ok(touching(home[0]!, home[1]!));
});

test('the surroundings follow from the words when nobody named them', () => {
  const at = (premise: string, ground: 'sand' | 'concrete', indoor: boolean) => settingOf({ premise, places: [{ name: 'X', description: '', ground, indoor }] });
  assert.equal(at('Eine unbewohnte Insel.', 'sand', false), 'sea');
  assert.equal(at('Sechs Leute auf einer Raumstation.', 'concrete', true), 'space');
  assert.equal(at('Ten strangers in a locked room.', 'concrete', true), 'rock');
  assert.equal(at('Sechs Leute sitzen in einem Keller fest.', 'concrete', true), 'cellar');
});

test('a corridor is long and narrow and still touches every room it leads to', () => {
  const at = (name: string, exits: string[]) => ({ name, description: '', indoor: true, ground: 'concrete' as const, size: name === 'Hauptraum' ? 3 : 1, props: [], exits, facts: [] });
  for (const hall of ['Gang', 'Enger Gang', 'Flur', 'Hallway', 'Tunnel']) {
    const d = { ...draft(), places: [at('Hauptraum', [hall]), at(hall, ['Lagerraum', 'Abstellraum']), at('Lagerraum', []), at('Abstellraum', [])] };
    const w = build(d, 1), by = (n: string) => w.places.find((p) => p.name === n)!, g = by(hall);
    assert.ok(Math.max(g.w, g.h) >= 3 * Math.min(g.w, g.h), `${hall} ${g.w}x${g.h}`); assert.ok(!overlap(w));
    for (const n of ['Hauptraum', 'Lagerraum', 'Abstellraum']) assert.ok(touching(g, by(n)), `${hall} and ${n}`);
  }
  const w = build({ ...draft(), places: [at('Eingang', ['Ausgang']), at('Ausgang', [])] }, 1); assert.ok(w.places.every((p) => p.w === 5 && p.h === 4), 'an entrance is no corridor');
});

test('rooms that are connected share a wall, and nothing overlaps', () => {
  const place = (name: string, exits: string[], indoor: boolean, ground: 'wood' | 'grass' | 'water' = 'wood', size = 1) => ({ name, description: '', indoor, ground, size, props: [], exits, facts: [] });
  const d = { ...draft(), places: [place('Flur', ['Küche', 'Bad', 'Salon', 'Garten'], true), place('Küche', [], true), place('Bad', [], true), place('Salon', [], true, 'wood', 2), place('Garten', ['See'], false, 'grass', 3), place('See', [], false, 'water', 2)] };
  d.people.forEach((p) => { p.place = 'Flur'; }); d.items.forEach((i) => { i.place = 'Flur'; });
  const w = build(d, 1), by = (n: string) => w.places.find((p) => p.name === n)!;
  assert.ok(!overlap(w));
  for (const n of ['Küche', 'Bad', 'Salon']) { assert.ok(touching(by('Flur'), by(n)), n); const [a, b] = gates(by('Flur'), by(n)); assert.deepEqual(a, b, 'one door for both'); }
  assert.ok(!touching(by('Garten'), by('Flur')) && !touching(by('Garten'), by('See')));
  const before = w.places.map((p) => [p.x, p.y]);
  addPlace(w, { name: 'Keller', description: 'Ein Raum mit zwei Regalen.', ground: 'stone', indoor: true }, [by('Küche')]);
  assert.deepEqual(w.places.slice(0, -1).map((p) => [p.x, p.y]), before, 'a new place moves no old one');
  assert.ok(!overlap(w)); assert.equal(count(by('Keller').props, 'shelf'), 2);
});

test('sixteen places of any kind find room', () => {
  for (let seed = 1; seed < 12; seed++) {
    const places = Array.from({ length: 16 }, (_, i) => ({ id: `o${i}`, x: 0, y: 0, w: 5, h: 4, indoor: (i * seed) % 3 === 0, ground: (i * seed) % 5 === 0 ? 'water' as const : 'grass' as const, exits: i ? [`o${(i * seed) % i}`] : [] }));
    layout(places, places.map((_, i) => 1 + ((i * seed) % 3)));
    assert.ok(!overlap({ places } as unknown as World), `seed ${seed}`);
  }
});

test('an older world gets the new map at every step', async () => {
  const store = await Store.open(null), w0 = build(draft(), 3);
  w0.places.forEach((p, i) => { p.x = i * 40; p.description = 'Zwei Stahltüren.'; p.props = []; });
  const run = await store.createRun('Old', w0), w1 = structuredClone(w0); w1.t = 30;
  w1.places.push({ ...structuredClone(w0.places[1]!), id: 'o99', name: 'Neu', x: 500, exits: [w0.places[0]!.id] });
  await store.append(run, 1, w0, w1, []);
  const w2 = structuredClone(w1); w2.t = 60; w2.places[2]!.name = 'Alt'; await store.append(run, 2, w1, w2, []);
  await store.pg.exec('delete from format'); await (store as unknown as { upgrade: () => Promise<void> }).upgrade();
  const s = await Promise.all([0, 1, 2].map((n) => store.stateAt(run, n)));
  for (const x of s) { assert.ok(!overlap(x!)); assert.ok(x!.places.every((p) => p.x < 40 && count(p.props, 'door') === 2)); }
  assert.deepEqual(s[2]!.places.slice(0, 2).map((p) => [p.x, p.y]), s[0]!.places.map((p) => [p.x, p.y]));
  assert.equal(s[2]!.places[2]!.name, 'Alt'); assert.equal(s[2]!.t, 60); assert.ok(diff(s[1], s[2]));
  await store.pg.close();
});
