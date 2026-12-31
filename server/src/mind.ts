/** Everything the model is asked: decide, judge, reflect, direct, narrate and invent scenarios. The words are in i18n. */
import { canTalk, allMoves, legalMoves, menu, others, type Move, witness } from './actions.ts';
import { type Language, texts } from './i18n/index.ts';
import { ask, prose, text, type Schema } from './llm.ts';
import { type Gender, slots } from './cast.ts';
import { building, buried, fit, furnish, HOUSEHOLD, sensible, SETTINGS, settle, type Setting } from './map.ts';
import { GROUNDS, ITEM_KINDS, PROPS, type ItemKind, type Person, type Place, type World, type WorldEvent, clamp, clockOf, connect, dayOf, disconnect, hurt, itemsOf, living, newId, person, place, present, random, relate, remember, transfer, useUp, visibleItems } from './world.ts';

const obj = (properties: Record<string, unknown>): Schema => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
const list = (items: unknown, max: number, min = 0) => ({ type: 'array', items, maxItems: max, minItems: min });
const int = (minimum: number, maximum: number) => ({ type: 'integer', minimum, maximum });

/** The word for a value: one more word than limits. */
const word = (words: string[], limits: number[], v: number) => words[limits.filter((l) => v >= l).length]!;
export function bodyText(w: World, p: Person) {
  const n = p.needs, b = texts(w.language).body, steps = [35, 65, 90];
  return [...(w.rules.needs ? [word(b.hunger, steps, n.hunger), word(b.thirst, steps, n.thirst)] : []), word(b.fatigue, steps, n.fatigue), word(b.stress, steps, n.stress), word(b.health, [25, 55, 85], p.health)].join(', ');
}
const when = (w: World, t: number) => texts(w.language).when(dayOf(w, t), clockOf(w, t));
const things = (w: World, items: { name: string; qty: number }[]) => items.map((i) => `${i.qty}x ${i.name}`).join(', ') || texts(w.language).nothing;
const names = (w: World, ids: string[]) => ids.map((e) => place(w, e)?.name ?? '').filter(Boolean);

/** Same for everybody in a run, so the server can reuse it from its cache. */
const system = (w: World) => { const t = texts(w.language); return t.person({ moves: allMoves(t), premise: w.premise, tone: w.tone, needs: w.rules.needs, death: w.rules.death }); };

/**
 * The prompt of one person, as several messages. The model server can only continue from the end of an earlier message,
 * so what is new since the last decision is a message of its own, and everything before it stays exactly the same.
 */
export function situation(w: World, p: Person, mute = false): string[] {
  const t = texts(w.language), here = place(w, p.placeId) as Place, line = (m: Person['memories'][number]) => `${when(w, m.t)}: ${m.text}`;
  if (p.memories.filter((m) => (m.turn ?? 0) >= p.logFrom).length > 44) p.logFrom = p.memories.at(-14)!.turn ?? 0;
  const cut = p.logFrom, recent = p.memories.filter((m) => (m.turn ?? 0) >= cut), since = recent[0]?.t ?? 0;
  const old = p.memories.filter((m) => (m.turn ?? 0) < cut && m.weight >= 1.5).sort((a, b) => b.weight * (1 + b.t / (since + 1)) - a.weight * (1 + a.t / (since + 1))).slice(0, 12).sort((a, b) => a.t - b.t);
  const log = [...Map.groupBy(recent, (m) => m.turn ?? 0).values()].map((l) => l.map((m) => `- ${line(m)}`).join('\n'));
  p.turn++;
  const near = others(w, p);
  return [t.identity({ ...p, old: old.map(line) }), ...log, t.now({
    views: w.people.filter((o) => o.id !== p.id && (p.relations[o.id] || o.placeId === p.placeId)).map((o) => { const r = p.relations[o.id]; return { name: o.name, role: o.role, feeling: word(t.feelings, [-59, -24, 15, 45, 75], r?.value ?? 0), note: r?.note ?? '', dead: !o.alive }; }),
    when: when(w, w.t), place: here.name, description: [here.description, ...here.facts].join(' '), exits: names(w, here.exits),
    near: near.map((o) => ({ name: o.name, doing: o.sleeping ? t.doing.sleeping : o.doing || t.doing.standing, ill: o.health < 55 })),
    dead: w.people.filter((o) => !o.alive && o.placeId === p.placeId).map((o) => o.name),
    seen: things(w, visibleItems(w, p)), carried: things(w, itemsOf(w, p.id)), body: bodyText(w, p), plan: p.plan,
    hush: mute ? 'mute' : near.length && !canTalk(w, p) ? 'quiet' : null, possible: menu(legalMoves(w, p, mute)),
  })];
}

export const decide = (w: World, p: Person, signal?: AbortSignal, mute = false) =>
  ask<Move>({ system: system(w), user: situation(w, p, mute), schema: legalMoves(w, p, mute), maxTokens: 700, temperature: 0.7, signal, seat: w.people.indexOf(p) });

/* ---------- consequences in the open world ---------- */

export type Effect =
  | { kind: 'item_new'; name: string; qty: number; type: ItemKind } | { kind: 'item_gone' | 'takes'; name: string; qty: number }
  | { kind: 'health' | 'stress'; who: string; points: number }
  | { kind: 'fact_new' | 'fact_gone'; place: string; text: string }
  | { kind: 'path_open' | 'path_closed'; from: string; to: string }
  | { kind: 'place_new'; name: string; description: string; ground: Place['ground']; indoor: boolean; from: string };

function effects(w: World, items: string[], big: boolean): Schema {
  const people = { enum: living(w).map((p) => p.name) }, places = { enum: w.places.map((p) => p.name) }, known = { enum: [...new Set(items)] };
  const facts = w.places.flatMap((p) => p.facts);
  const kinds: Schema[] = [
    obj({ kind: { const: 'item_new' }, name: text(40, 2), qty: int(1, big ? 30 : 3), type: { enum: ITEM_KINDS } }),
    obj({ kind: { const: 'health' }, who: people, points: int(big ? -60 : -30, 25) }), obj({ kind: { const: 'stress' }, who: people, points: int(-40, 40) }),
    obj({ kind: { const: 'fact_new' }, place: places, text: text(110, 5) }),
  ];
  if (items.length && !big) kinds.push(obj({ kind: { const: 'takes' }, name: known, qty: int(1, 20) }));
  if (items.length) kinds.push(obj({ kind: { const: 'item_gone' }, name: known, qty: int(1, 30) }));
  if (facts.length) kinds.push(obj({ kind: { const: 'fact_gone' }, place: places, text: { enum: [...new Set(facts)] } }));
  if (w.places.length > 1) kinds.push(obj({ kind: { const: 'path_open' }, from: places, to: places }), obj({ kind: { const: 'path_closed' }, from: places, to: places }));
  if (big && w.places.length < 16) kinds.push(obj({ kind: { const: 'place_new' }, name: text(28, 3), description: text(160, 10), ground: { enum: GROUNDS }, indoor: { type: 'boolean' }, from: places }));
  return list({ anyOf: kinds }, big ? 8 : 3) as Schema;
}

/** "water bottle" and "water bottles (6)" are the same thing. */
const alike = (a: string, b: string) => { const x = a.toLowerCase(), y = b.toLowerCase(), n = Math.max(5, Math.min(x.length, y.length) - 2); return x.slice(0, n) === y.slice(0, n) || x.includes(y) || y.includes(x); };

export function applyEffects(w: World, effects: Effect[], placeId: string, by: Person | null): WorldEvent[] {
  const out: WorldEvent[] = [], { cause } = texts(w.language);
  const at = (n: string) => w.places.find((p) => p.name === n), who = (n: string) => living(w).find((x) => x.name === n);
  for (const e of effects) switch (e.kind) {
    case 'takes': { const i = by && w.items.find((x) => x.name === e.name && x.placeId === placeId && (!x.hiddenBy || x.hiddenBy === by.id)); if (i) transfer(w, i, e.qty, { ownerId: by.id }); break; }
    case 'item_new': // A person cannot conjure more of what already exists; only an event may bring supplies.
      if (!by || !w.items.some((x) => alike(x.name, e.name))) w.items.push({ id: newId(w, 'i'), name: e.name, kind: e.type, qty: e.qty, placeId: by ? null : placeId, ownerId: by?.id ?? null, hiddenBy: null });
      break;
    case 'item_gone': { const i = w.items.find((x) => x.name === e.name && by && x.ownerId === by.id) ?? w.items.find((x) => x.name === e.name && x.placeId === placeId); if (i) useUp(w, i, e.qty); break; }
    case 'health': { const p = who(e.who); if (!p) break; if (e.points < 0) out.push(...hurt(w, p, -e.points, by ? (by === p ? cause.ownAct : cause.actOf(by.name)) : cause.event)); else p.health = clamp(p.health + e.points, 0, 100); break; }
    case 'stress': { const p = who(e.who); if (p) p.needs.stress = clamp(p.needs.stress + e.points, 0, 100); break; }
    case 'fact_new': { const o = at(e.place); if (o && !o.facts.includes(e.text)) o.facts = [...o.facts, e.text].slice(-6); break; }
    case 'fact_gone': { const o = at(e.place); if (o) o.facts = o.facts.filter((f) => f !== e.text); break; }
    case 'path_open': case 'path_closed': { const a = at(e.from), b = at(e.to); if (a && b) (e.kind === 'path_open' ? connect : disconnect)(w, a.id, b.id); break; }
    case 'place_new': {
      if (at(e.name)) break;
      const from = at(e.from), known = [...w.places];
      const n: Place = { id: newId(w, 'o'), name: e.name, description: e.description, indoor: e.indoor, ground: e.ground, x: 0, y: 0, w: 5, h: 4, props: furnish([], e.description, e.indoor), exits: [], facts: [], talk: 0, quietUntil: 0 };
      w.places.push(n); if (from) connect(w, from.id, n.id);
      fit(n, w.places); settle(n, known);
    }
  }
  return out;
}

type Found = Omit<Extract<Effect, { kind: 'place_new' }>, 'kind' | 'from'>;
/** Where a free action left somebody. A place nobody knew is added, and everybody else can follow. */
export function arrive(w: World, p: Person, name: string, found?: Found): WorldEvent[] {
  const t = texts(w.language), here = place(w, p.placeId) as Place;
  if (found) applyEffects(w, [{ kind: 'place_new', from: here.name, ...found }], here.id, p);
  const to = w.places.find((o) => o.name === (found?.name ?? name));
  if (!p.alive || !to || to === here) return [];
  connect(w, here.id, to.id);
  witness(w, p, t.memory.left(p.name, to.name), 2);
  p.placeId = to.id; p.doing = t.doing.arriving(to.name);
  witness(w, p, t.memory.cameIn(p.name, to.name), 0.5);
  return [{ t: w.t, kind: 'move', placeId: here.id, actorId: p.id, targetId: null, text: t.event.goes(p.name, here.name, to.name), weight: found ? 2 : 0 }];
}

/** A free action. A die roll decides how well it goes, the model only fills in what that means. */
export async function judge(w: World, p: Person, what: string, signal?: AbortSignal): Promise<WorldEvent[]> {
  const t = texts(w.language), here = place(w, p.placeId) as Place;
  const luck = Math.round(random(w) * 100);
  const items = [...itemsOf(w, p.id), ...visibleItems(w, p)];
  // Left as an optional detail, the model tells of a corridor and forgets to create it. So it has to say where the person ends up.
  const known = [here.name, ...names(w, here.exits)], common = { weight: int(0, 3), effects: effects(w, items.map((i) => i.name), false) };
  const shapes = [obj({ result: text(420, 25), endsIn: { enum: known }, ...common })];
  if (w.places.length < 16) shapes.push(obj({ result: text(420, 25), endsIn: { const: t.newPlace }, newPlace: obj({ name: text(28, 3), description: text(200, 10), ground: { enum: GROUNDS }, indoor: { type: 'boolean' } }), ...common }));
  const r = await ask<{ result: string; weight: number; endsIn: string; newPlace?: Found; effects: Effect[] }>({
    system: t.judge({ premise: w.premise, tone: w.tone, places: w.places.map((o) => o.name) }),
    user: t.judgeAsk({ place: [`${here.name}.`, here.description, ...here.facts].join(' '), exits: names(w, here.exits), present: present(w, here.id).map((o) => o.name), things: things(w, items), person: `${p.name}, ${p.role}, ${bodyText(w, p)}`, what, luck }),
    schema: { anyOf: shapes }, maxTokens: 700, temperature: 0.55, signal,
  });
  remember(p, w.t, t.memory.tried(what, r.result), 1 + r.weight);
  witness(w, p, r.result, 0.8 + r.weight * 0.8);
  const events: WorldEvent[] = [{ t: w.t, kind: 'action', placeId: here.id, actorId: p.id, targetId: null, text: r.result, weight: r.weight }, ...applyEffects(w, r.effects, here.id, p)];
  return [...events, ...arrive(w, p, r.endsIn, r.newPlace)];
}

/** Something happens to the world: sent by the user or by the director. */
export async function happen(w: World, wish: string, origin: 'god' | 'world', signal?: AbortSignal): Promise<WorldEvent[]> {
  const t = texts(w.language);
  const r = await ask<{ event: string; where: string; effects: Effect[] }>({
    system: t.happen(w),
    user: t.happenAsk({ when: when(w, w.t), wish, places: w.places.map((o) => ({ name: o.name, description: [o.description, ...o.facts].join(' '), present: present(w, o.id).map((p) => p.name), things: things(w, w.items.filter((i) => i.placeId === o.id)) })) }),
    schema: obj({ event: text(600, 10), where: { enum: [...w.places.map((p) => p.name), t.everywhere] }, effects: effects(w, w.items.map((i) => i.name), true) }), maxTokens: 900, temperature: 0.6, signal,
  });
  const at = w.places.find((p) => p.name === r.where);
  const out: WorldEvent[] = [{ t: w.t, kind: origin, placeId: at?.id ?? null, actorId: null, targetId: null, text: r.event, weight: 3 }];
  for (const p of living(w)) if (!at || p.placeId === at.id) { remember(p, w.t, r.event, 4); p.sleeping = false; p.nextAt = Math.min(p.nextAt, w.t + 1 + Math.floor(random(w) * 4)); }
  for (const o of w.places) if (!at || o === at) { o.quietUntil = 0; o.talk = 0; }
  return [...out, ...applyEffects(w, r.effects, at?.id ?? w.places[0]!.id, null)];
}

export async function direct(w: World, recent: string[], signal?: AbortSignal): Promise<WorldEvent[]> {
  const t = texts(w.language);
  const r = await ask<{ idea: string }>({ system: t.direct, user: t.directAsk({ premise: w.premise, tone: w.tone, people: living(w), recent }), schema: obj({ idea: text(400, 15) }), maxTokens: 220, temperature: 0.8, signal });
  return happen(w, r.idea, 'world', signal);
}

/** When someone falls asleep: the day becomes a few lasting memories and a new view of themselves. */
export async function reflect(w: World, p: Person, signal?: AbortSignal): Promise<void> {
  const day = p.memories.filter((m) => m.t >= p.reflectedAt && m.weight >= 0.5);
  if (day.length < 6) return;
  const known = w.people.filter((o) => o.id !== p.id && day.some((m) => m.text.includes(o.name)));
  const r = await ask<{ self: string; keep: string[]; plan: string; people: { who: string; change: number; view: string }[] }>({
    system: system(w), user: texts(w.language).reflectAsk({ ...p, day: day.slice(-70).map((m) => `${when(w, m.t)}: ${m.text}`) }),
    schema: obj({ self: text(600, 20), keep: list(text(280, 10), 5, 1), plan: text(220, 5), people: list(obj({ who: { enum: known.length ? known.map((o) => o.name) : [p.name] }, change: int(-25, 25), view: text(180, 5) }), known.length ? 4 : 0) }),
    maxTokens: 1000, temperature: 0.6, signal,
  });
  p.self = r.self; p.plan = r.plan;
  p.memories = [...p.memories.filter((m) => m.t < p.reflectedAt || m.weight >= 2.5), ...r.keep.map((x) => ({ t: w.t, text: x, weight: 3, turn: p.turn }))].sort((a, b) => a.t - b.t);
  for (const m of r.people) { const o = w.people.find((x) => x.name === m.who && x.id !== p.id); if (o) relate(w, p, o, m.change, m.view); }
  p.reflectedAt = w.t;
}

export type Chapter = { title: string; text: string; tension: number; turning: string };
export const narrate = (w: World, events: WorldEvent[], before: string, signal?: AbortSignal) => {
  const t = texts(w.language), name = (id: string | null) => person(w, id)?.name ?? '';
  const log = events.map((e) => `${when(w, e.t)} [${place(w, e.placeId)?.name ?? t.everywhere}] ${e.kind === 'speech' ? t.log.said(name(e.actorId), e.targetId ? name(e.targetId) : null, e.text) : e.kind === 'relation' ? t.log.relation(name(e.actorId), name(e.targetId), e.text, `${(e.delta ?? 0) > 0 ? '+' : ''}${e.delta}`) : e.text}`).join('\n');
  return ask<Chapter>({ system: t.narrate(w.premise), user: t.narrateAsk(before, log), schema: obj({ title: text(80, 4), text: text(1400, 40), tension: int(0, 100), turning: text(260, 0) }), maxTokens: 900, temperature: 0.5, signal });
};

/* ---------- inventing a scenario ---------- */

export type Draft = {
  language: Language; title: string; premise: string; tone: string; startMinute: number; setting?: Setting; rules: World['rules'];
  places: { name: string; description: string; indoor: boolean; ground: Place['ground']; size: number; props: string[]; exits: string[]; facts: string[] }[];
  people: { name: string; age: number; role: string; character: string; goal: string; secret: string; voice: string; place: string }[];
  items: { name: string; kind: ItemKind; qty: number; place: string; hidden: boolean }[];
  relations: { from: string; to: string; value: number; note: string }[];
};
export type InventStage = 'world' | 'people' | 'things';

const OUTDOORS = new Set<string>(['grass', 'sand', 'earth', 'water', 'snow']);
const noStop = (s: string) => s.replace(/\.$/, '');

export async function invent(idea: string, count: number, language: Language, onStage: (s: InventStage) => void, signal?: AbortSignal): Promise<Draft> {
  const t = texts(language), system = t.invent;
  onStage('world');
  // First the plan, then every place on its own, knowing its neighbours. In one go the model tends to stop after the first room.
  const about = { title: text(50, 3), premise: prose(900, 60), tone: prose(90, 5), startHour: int(6, 20), supplies: { type: 'boolean' }, setting: { enum: SETTINGS } }, title = { type: 'string', pattern: '^[A-ZÄÖÜ][A-Za-zÄÖÜäöüßé]{1,17}( [A-Za-zÄÖÜäöüßé]{2,14})?$' };
  const draw = () => ask<{ title: string; premise: string; tone: string; startHour: number; supplies: boolean; setting: Setting; places: string[] }>({
    system, user: t.inventWorld(idea, count), schema: { anyOf: [obj({ ...about, oneRoom: { const: true }, places: list(title, 1, 1) }), obj({ ...about, oneRoom: { const: false }, places: list(title, 8, 4) })] }, maxTokens: 1000, temperature: 0.6, signal,
  });
  let plan = await draw();
  // Now and then the model slips into English in the middle of a German sentence.
  if (language === 'de' && (plan.premise.match(/\b(the|and|of|with|to|only|by)\b/gi)?.length ?? 0) > 1) plan = await draw();
  if (plan.setting === 'rock' && buried(idea)) plan.setting = 'cellar';
  const titles = [...new Set(plan.places)], pairs = titles.flatMap((a, i) => titles.slice(i + 1).map((b) => `${a} | ${b}`));
  const site = await ask<{ places: Record<string, Omit<Draft['places'][number], 'name' | 'exits' | 'facts'>>; paths: string[] }>({
    system, user: t.inventPlaces({ idea, premise: plan.premise, places: titles }),
    schema: obj({ places: obj(Object.fromEntries(titles.map((n) => [n, obj({ description: prose(260, 25), indoor: { type: 'boolean' }, ground: { enum: GROUNDS }, size: int(1, 3), props: list({ enum: PROPS }, 7, 1) })]))), paths: list({ enum: pairs.length ? pairs : ['-'] }, Math.min(pairs.length, titles.length + 3), Math.min(titles.length - 1, pairs.length)) }),
    maxTokens: 320 * titles.length + 300, temperature: 0.5, signal,
  });
  const world = { ...plan, places: titles.map((name) => ({ name, ...site.places[name]! })) };
  if (world.places.length === 1) world.places[0]!.size = 3;
  for (const o of world.places) {
    // The model likes to call a beach a room.
    if (building(o.name)) { o.indoor = true; if (OUTDOORS.has(o.ground)) o.ground = 'wood'; }
    if (OUTDOORS.has(o.ground)) o.indoor = false;
    // What the text shows has to be in the picture, and a wardrobe does not belong on a beach.
    o.props = furnish(sensible(o.props, o.name, o.indoor), o.description, o.indoor).filter((x) => (o.indoor || !HOUSEHOLD.has(x)) && (x !== 'palm' || world.setting === 'sea' || world.setting === 'desert'));
  }
  const names = world.places.map((o) => o.name), somewhere = { enum: names };
  const head = t.inventHead({ idea, ...world });

  onStage('people');
  const people: Draft['people'] = [], cast = slots(idea, count);
  // The gender comes before the name, so the name follows it.
  const Person = (g: Gender | null) => obj({ gender: g ? { const: g } : { enum: ['man', 'woman'] }, name: text(16, 2), age: int(18, 90), role: text(60, 3), character: text(400, 20), voice: text(240, 10), goal: text(260, 10), secret: text(300, 10), place: somewhere });
  while (people.length < count) {
    const who = cast.slice(people.length, people.length + 4);
    const r = await ask<{ people: Record<string, Draft['people'][number] & { gender: Gender }> }>({ system, user: t.inventPeople(head, people, who), schema: obj({ people: obj(Object.fromEntries(who.map((g, i) => [`person${i + 1}`, Person(g)]))) }), maxTokens: 460 * who.length, temperature: 0.65, signal });
    for (const { gender: _, ...p } of Object.values(r.people)) if (people.length < count) {
      const first = p.name.trim().split(' ')[0]!;
      people.push({ ...p, role: noStop(p.role), name: people.some((x) => x.name === first) ? `${first} ${'BCDEFGH'[people.length % 7]}` : first });
    }
  }

  onStage('things');
  const who = { enum: people.map((p) => p.name) };
  const stock = (min: number) => list(obj({ name: text(34, 3), qty: int(1, 99), place: somewhere, hidden: { type: 'boolean' } }), 5, min);
  const need = world.supplies ? 1 : 0;
  const rest = await ask<{ relations: Draft['relations'] } & Record<ItemKind, Omit<Draft['items'][number], 'kind'>[]>>({
    system, user: t.inventThings(head, people),
    schema: obj({ food: stock(need), drink: stock(need), medicine: stock(0), weapon: stock(0), tool: stock(0), other: stock(1), relations: list(obj({ from: who, to: who, value: int(-80, 80), note: text(160, 5) }), Math.min(24, count * 2)) }),
    maxTokens: 3000, temperature: 0.6, signal,
  });
  const exits: Record<string, Set<string>> = Object.fromEntries(names.map((n) => [n, new Set<string>()]));
  for (const pair of site.paths) { const [a, b] = pair.split(' | '); if (a && b) { exits[a]?.add(b); exits[b]?.add(a); } }
  // Every place has to be reachable from the first one.
  for (let i = 0; i < names.length; i++) {
    const reach = new Set([names[0]!]);
    for (const n of reach) for (const e of exits[n] ?? []) reach.add(e);
    const lost = names.find((n) => !reach.has(n));
    if (!lost) break;
    exits[names[0]!]!.add(lost); exits[lost]!.add(names[0]!);
  }
  return {
    language, title: noStop(world.title), premise: world.premise, tone: noStop(world.tone), startMinute: world.startHour * 60, setting: world.setting,
    rules: { needs: world.supplies, death: true, director: 1, pace: 'normal', hungerFactor: 1, endDay: null },
    places: world.places.map((o) => ({ ...o, exits: [...exits[o.name]!], facts: [] })), people,
    items: ITEM_KINDS.flatMap((kind) => rest[kind].map((d) => ({ ...d, name: noStop(d.name), kind }))),
    relations: rest.relations.filter((r) => r.from !== r.to),
  };
}
