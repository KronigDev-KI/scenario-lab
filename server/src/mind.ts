/** Everything the model is asked: decide, judge, reflect, direct, narrate and invent scenarios. The words are in i18n. */
import { canTalk, allMoves, legalMoves, menu, others, type Move, witness } from './actions.ts';
import { aware, bodyLook, bodyName, burden, type Deed, deadAt, deeds, doTo, foul, hasBlade, helpless, holders, human, itemName, knockOut, letGo, liftable, lockedIn, nerve, type Part, rouse, sicken, smellAt, soothe, spoiled, stageOf, takePart, travel, visibleDead } from './body.ts';
import { type Language, texts } from './i18n/index.ts';
import { ask, prose, text, type Schema } from './llm.ts';
import { type Gender, slots } from './cast.ts';
import { building, buried, fit, furnish, HOUSEHOLD, sensible, SETTINGS, settle, type Setting } from './map.ts';
import { GROUNDS, type Item, ITEM_KINDS, PROPS, type ItemKind, type Person, type Place, type Trap, type World, type WorldEvent, clamp, clockOf, connect, dayOf, disconnect, hurt, itemsOf, living, newId, person, place, present, random, relate, remember, transfer, useUp, visibleItems } from './world.ts';

const obj = (properties: Record<string, unknown>): Schema => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
const list = (items: unknown, max: number, min = 0) => ({ type: 'array', items, maxItems: max, minItems: min });
const int = (minimum: number, maximum: number) => ({ type: 'integer', minimum, maximum });

/** The word for a value: one more word than limits. */
const word = (words: string[], limits: number[], v: number) => words[limits.filter((l) => v >= l).length]!;
/** Poison, illness or a wound that is at work right now. */
const unwell = (w: World, p: Person) => !!p.ill?.some((i) => i.from < w.t && i.until > w.t);
/** What one can see of somebody. The game master also gets to know who sleeps. */
function stateOf(w: World, p: Person, asleep = false): string[] {
  const { state: s } = texts(w.language), out = (p.out ?? 0) > w.t, held = holders(w, p)[0];
  return [...(out ? [s.out] : asleep && p.sleeping ? [s.asleep] : []), ...(p.bound ? [s.bound] : []), ...(p.locked === p.placeId ? [s.locked] : []), ...(p.health < 55 || unwell(w, p) ? [s.ill] : []), ...(held ? [s.carried(held.name)] : [])];
}
export function bodyText(w: World, p: Person) {
  const n = p.needs, b = texts(w.language).body, steps = [35, 65, 90];
  return [...(w.rules.needs ? [word(b.hunger, steps, n.hunger), word(b.thirst, steps, n.thirst)] : []), word(b.fatigue, steps, n.fatigue), word(b.stress, steps, n.stress), word(b.health, [25, 55, 85], p.health), ...(unwell(w, p) ? [b.ill] : [])].join(', ');
}
const when = (w: World, t: number) => texts(w.language).when(dayOf(w, t), clockOf(w, t));
const things = (w: World, items: Item[], viewer: Person | null) => items.map((i) => `${i.qty}x ${itemName(w, i, viewer)}`).join(', ') || texts(w.language).nothing;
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
  const near = others(w, p), known = aware(w, p), seen = (p.seen ??= {}), load = burden(w, p), held = holders(w, p)[0];
  for (const o of near) seen[o.id] = w.t;
  // Somebody dead whom nobody recognises is simply missing, wherever they lie.
  const gone = (o: Person) => known[o.id] !== true && (o.placeId !== p.placeId || !o.alive);
  return [t.identity({ ...p, old: old.map(line) }), ...log, t.now({
    views: w.people.filter((o) => o.id !== p.id && (p.relations[o.id] || (o.placeId === p.placeId && (o.alive || known[o.id] === true)))).map((o) => { const r = p.relations[o.id]; return { name: o.name, role: o.role, feeling: word(t.feelings, [-59, -24, 15, 45, 75], r?.value ?? 0), note: r?.note ?? '', dead: known[o.id] === true && !o.alive, missing: gone(o) && seen[o.id] !== undefined && w.t - seen[o.id]! >= 720 ? t.missing(when(w, seen[o.id]!)) : '' }; }),
    limits: p.limits || t.limits, when: when(w, w.t), place: here.name, description: [here.description, ...here.facts].join(' '), exits: names(w, here.exits),
    near: near.map((o) => ({ name: o.name, doing: (o.out ?? 0) > w.t ? t.doing.out : o.sleeping ? t.doing.sleeping : o.doing || t.doing.standing, state: stateOf(w, o).filter((s) => s !== t.state.out) })),
    dead: visibleDead(w, p.placeId, p).map((x) => `${bodyName(w, x, p)} (${bodyLook(w, x)})`), smell: t.smell[smellAt(w, p.placeId)] ?? '',
    hold: [...(p.bound ? [t.hold.bound] : []), ...(p.locked === p.placeId ? [t.hold.locked] : []), ...(load ? [t.hold.carries(load.alive ? load.name : bodyName(w, load, p), liftable(w, load, holders(w, load)))] : []), ...(held ? [t.hold.carried(held.name)] : [])],
    seen: things(w, visibleItems(w, p), p), carried: things(w, itemsOf(w, p.id), p), body: bodyText(w, p), plan: p.plan,
    hush: mute ? 'mute' : near.length && !canTalk(w, p) ? 'quiet' : null, possible: menu(legalMoves(w, p, mute)),
  })];
}

export const decide = (w: World, p: Person, signal?: AbortSignal, mute = false) =>
  ask<Move>({ system: system(w), user: situation(w, p, mute), schema: legalMoves(w, p, mute), maxTokens: 700, temperature: 0.7, signal, seat: p.id });

/* ---------- consequences in the open world ---------- */

export type Effect =
  | { kind: 'item_new' | 'food_new'; name: string; qty: number; type: ItemKind } | { kind: 'item_gone' | 'broken' | 'takes'; name: string; qty: number } | { kind: 'gives'; name: string; qty: number; to: string } | { kind: 'puts'; name: string; qty: number; hidden: boolean }
  | { kind: 'cook'; name: string; how: 'cooked' | 'smoked' | 'dried' } | { kind: 'poison'; name: string; qty: number; deadly: boolean }
  | { kind: 'trap'; what: string; place: string; goes_off: 'after_minutes' | 'someone_enters' | 'item_taken'; minutes: number; item: string } | { kind: 'trap_gone'; what: string }
  | { kind: 'stress'; who: string; points: number }
  | { kind: 'fact_new' | 'fact_gone'; place: string; text: string }
  | { kind: 'path_open' | 'path_closed'; from: string; to: string }
  | { kind: 'place_new'; name: string; description: string; ground: Place['ground']; indoor: boolean; from: string };
/** What an act newly does to a body. The words say so on purpose: given "hurt", the model names those who already were. */
const HARMS = ['unharmed', 'treated', 'injured', 'tortured', 'assaulted', 'badly_injured', 'sickened', 'dying', 'killed'] as const;
const GENTLE = ['unharmed', 'treated', 'injured'] as const;
/** What fire and explosions do. */
const BLASTS = ['unharmed', 'injured', 'badly_injured', 'dying', 'killed'] as const;
const STATES = ['same', 'bound', 'locked_in', 'unconscious', 'free', 'awake', 'helped_along', 'dragged_off'] as const;
/** They end up where the act ends: led and carried out of need, or against their will. */
const ALONG = new Set<string>(['helped_along', 'dragged_off']);
/** What an act does to somebody, in words. The rules turn it into health, so the text and the numbers cannot drift apart. */
export type Fate = { who: string; body: (typeof HARMS)[number]; state: (typeof STATES)[number]; saw_who?: boolean };
/** Something somebody does, or something prepared that goes off. */
export type Act = { by: string | null; placeId: string; what: string; minutes: number; trap?: Trap; /** They have just said that they would hurt nobody. */ gentle?: boolean };
export type Verdict = {
  force?: 'none' | 'fire' | 'explosion'; people?: Fate[]; bodies?: { who: string; done: Deed[]; takes?: { part: Part; qty: number }[] }[];
  result: string; outcome?: string; secret?: boolean; weight: number; endsIn: string; newPlace?: Found; effects: Effect[]; luck?: number;
  /** Who is dead once the text is told, as the model reads its own text. */
  dead_now?: string[];
};

/** Who can be hit, and in which way. Where nobody can die, death is not even on offer. */
function fates(w: World, who: Person[], along: boolean, seen: boolean, actor: Person | null = null, o: { /** They would hurt nobody. */ gentle?: boolean; /** They want to die, or it goes wrong. */ deadly?: boolean } = {}): Schema {
  const held = who.some((p) => p.bound || p.locked), out = who.some((p) => (p.out ?? 0) > w.t);
  const harms = HARMS.filter((h) => w.rules.death || (h !== 'killed' && h !== 'dying')), fate = (some: Person[], body: readonly string[]) => obj({
    who: { enum: some.map((p) => p.name) }, body: { enum: body },
    state: { enum: STATES.filter((s) => (s !== 'free' || held) && (s !== 'awake' || out) && (!ALONG.has(s) || along)) }, ...(seen && { saw_who: { type: 'boolean' } }),
  }), others = who.filter((p) => p !== actor);
  // Somebody who wants to hurt nobody may push or slip, but does not kill in passing. And nobody dies of looking through a shelf: of their own act only those die who want to, or whom it goes wrong for.
  return list({ anyOf: [...(others.length ? [fate(others, o.gentle ? GENTLE : harms)] : []), ...(actor && who.includes(actor) ? [fate([actor], o.deadly ? harms : harms.filter((h) => h !== 'killed' && h !== 'dying'))] : [])] }, Math.min(who.length, 12)) as Schema;
}

const MEAL = new Set<ItemKind>(['food', 'drink']);
/** `by` sees things under the names they know, and an event under their plain ones. */
export function effects(w: World, items: Item[], by: Person | null, big: boolean): Schema {
  const people = { enum: living(w).map((p) => p.name) }, places = { enum: w.places.map((p) => p.name) }, label = (i: Item) => itemName(w, i, by), set = (l: Item[]) => ({ enum: [...new Set(l.map(label))] });
  const facts = w.places.flatMap((p) => p.facts);
  // Food is an effect of its own, or in a hungry world every rope and every crate becomes something to eat.
  const fresh = (kind: string, type: ItemKind[]) => obj({ kind: { const: kind }, name: text(40, 2), qty: int(1, big ? 30 : 3), type: { enum: type } });
  const kinds: Schema[] = [fresh('item_new', ITEM_KINDS.filter((k) => !MEAL.has(k))), fresh('food_new', [...MEAL]), obj({ kind: { const: 'fact_new' }, place: places, text: text(110, 5) })];
  if (living(w).length) kinds.push(obj({ kind: { const: 'stress' }, who: people, points: int(-40, 40) }));
  if (by) {
    const own = items.filter((i) => i.ownerId === by.id), other = items.filter((i) => i.ownerId !== by.id), near = present(w, by.placeId).filter((o) => o !== by);
    if (other.length) kinds.push(obj({ kind: { const: 'takes' }, name: set(other), qty: int(1, 20) }));
    // What lies about can be put away or handed on as well, without taking it first.
    const loose = items.filter((i) => i.ownerId === by.id || i.placeId);
    if (loose.length) kinds.push(obj({ kind: { const: 'puts' }, name: set(loose), qty: int(1, 20), hidden: { type: 'boolean' } }));
    if (loose.length && near.length) kinds.push(obj({ kind: { const: 'gives' }, name: set(loose), qty: int(1, 20), to: { enum: near.map((o) => o.name) } }));
  }
  // Tools and weapons outlast their use. They only go if they break, and the word for it says so.
  const lasting = items.filter((i) => i.kind === 'tool' || i.kind === 'weapon'), spent = items.filter((i) => big || !lasting.includes(i));
  if (spent.length) kinds.push(obj({ kind: { const: 'item_gone' }, name: set(spent), qty: int(1, 30) }));
  if (lasting.length && !big) kinds.push(obj({ kind: { const: 'broken' }, name: set(lasting), qty: { const: 1 } }));
  if (facts.length) kinds.push(obj({ kind: { const: 'fact_gone' }, place: places, text: { enum: [...new Set(facts)] } }));
  if (w.places.length > 1) kinds.push(obj({ kind: { const: 'path_open' }, from: places, to: places }), obj({ kind: { const: 'path_closed' }, from: places, to: places }));
  if (big && w.places.length < 16) kinds.push(obj({ kind: { const: 'place_new' }, name: text(28, 3), description: text(160, 10), ground: { enum: GROUNDS }, indoor: { type: 'boolean' }, from: places }));
  if (by) {
    const meals = items.filter((i) => i.kind === 'food' || i.kind === 'drink'), raw = items.filter((i) => i.part === 'flesh' && (i.state ?? 'raw') === 'raw'), here = place(w, by.placeId)!, traps = (w.traps ?? []).filter((x) => x.placeId === here.id);
    if (meals.length) kinds.push(obj({ kind: { const: 'poison' }, name: set(meals), qty: int(1, 30), deadly: { type: 'boolean' } }));
    if (raw.length) kinds.push(obj({ kind: { const: 'cook' }, name: set(raw), how: { enum: ['cooked', 'smoked', 'dried'] } }));
    if (traps.length) kinds.push(obj({ kind: { const: 'trap_gone' }, what: { enum: traps.map((x) => x.what) } }));
  }
  return list({ anyOf: kinds }, big ? 8 : 4) as Schema;
}

/** What somebody leaves ready to go off later. It is a decision of its own: among the effects a running fuse was often only noted down as a trace, and never went off. */
function left(w: World, items: Item[], by: Person): Schema {
  const here = place(w, by.placeId)!;
  return { anyOf: [obj({ goes_off: { enum: ['never', ...(w.traps?.some((x) => x.placeId === here.id) ? ['as_before'] : [])] } }), obj({ goes_off: { enum: ['after_minutes', 'someone_enters', 'item_taken'] }, minutes: int(1, 2880), what: text(180, 10), place: { enum: [here.name, ...names(w, here.exits)] }, item: { enum: ['-', ...new Set(items.map((i) => itemName(w, i, by)))] } })] };
}

/** What lies openly in the places next to this person: near enough to fetch it on the way. */
const nextDoor = (w: World, p: Person) => (p.bound || lockedIn(p) ? [] : w.items.filter((i) => i.qty > 0 && !i.hiddenBy && !!i.placeId && !!place(w, p.placeId)?.exits.includes(i.placeId)).slice(0, 14));

/** "water bottle" and "water bottles (6)" are the same thing. */
const alike = (a: string, b: string) => { const x = a.toLowerCase(), y = b.toLowerCase(), n = Math.max(5, Math.min(x.length, y.length) - 2); return x.slice(0, n) === y.slice(0, n) || x.includes(y) || y.includes(x); };
/** Parts of a body only come from a body, never out of thin air. */
const REMAINS = /fleisch|knochen|schädel|haut(?!creme)|skalp|gewebe|(?<!\p{L})haare?(?!\p{L})|zähne|(?<!\p{L})(?:meat|flesh|bones?|skull|hair|teeth|skin|scalp|tissue)(?!\p{L})/iu, FLESH = /fleisch|gewebe|hautst|(?:stück|streifen|fetzen|brocken)\s+(?:\p{L}+\s+)?(?:haut|fett|muskel)|(?<!\p{L})(?:meat|flesh|tissue|(?:piece|strip|shred|chunk|scrap)s?\s+of\s+(?:\p{L}+\s+)?(?:skin|fat|muscle))(?!\p{L})/iu;
const LIMBS = /schenkel|waden|rippen?(?!\p{L})|leber|niere|zunge|hirn|gedärm|innerei|mensch|leiche|(?<!\p{L})(?:thighs?|calf|ribs?|liver|kidneys?|tongue|brains?|guts|human|corpse)(?!\p{L})/iu;
const CORPSE = /leiche|leichnam|eingeweide|gedärm|gewebe|(?<!\p{L})(?:corpse|dead body|entrails|guts|tissue)(?!\p{L})/iu;
/** Whether a meal by this name can only be somebody who lies dead here. */
const ofBody = (w: World, placeId: string, name: string) => { const dead = deadAt(w, placeId); return dead.length > 0 && (REMAINS.test(name) || LIMBS.test(name) || dead.some((x) => name.toLowerCase().includes(x.name.split(' ')[0]!.toLowerCase()))); };
/** A name that ran into its limit ends with its last whole word. */
const whole = (name: string) => (name.length < 40 ? name : name.replace(/[\s,;(]+\S*$/u, ''));

/** `knows`: who sees it happen, and so knows of poison, traps and origins afterwards. */
export function applyEffects(w: World, effects: Effect[], placeId: string, by: Person | null, knows: string[] = by ? [by.id] : []): WorldEvent[] {
  const out: WorldEvent[] = [], t = texts(w.language), at = (n: string) => w.places.find((p) => p.name === n);
  const label = (i: Item) => itemName(w, i, by), here = (i: Item) => i.placeId === placeId && (!by || !i.hiddenBy || i.hiddenBy === by.id);
  const own = (n: string) => w.items.find((x) => label(x) === n && !!by && x.ownerId === by.id), lies = (n: string) => w.items.find((x) => label(x) === n && here(x)), near = (n: string) => own(n) ?? lies(n) ?? pocket(n) ?? (by ? nextDoor(w, by).find((x) => label(x) === n) : undefined);
  /** What somebody here carries can be stolen, spoiled or poisoned too. */
  const pocket = (n: string) => by ? w.items.find((x) => label(x) === n && x.ownerId !== by.id && person(w, x.ownerId)?.placeId === placeId) : undefined;
  // What goes into a meal stays in it: poison, and whose flesh it was.
  let mixed: Partial<Item> = {}, flesh = 0;
  const use = (e: { name: string; qty: number }) => {
    const i = near(e.name); if (!i) return;
    // A pot does not hold more of somebody than went into it.
    if (human(i)) flesh = (mixed.from === i.from ? flesh : 0) + Math.min(e.qty, i.qty);
    // Whoever knew of it and sees it go into the pot knows of it afterwards.
    const still = (l: string[] = []) => l.filter((id) => knows.includes(id));
    mixed = { ...mixed, ...(i.taint && { taint: { ...i.taint, knows: still(i.taint.knows) } }), ...(human(i) && { from: i.from, part: i.part, knows: still(i.knows) }), ...(i.age !== undefined && { age: i.age, state: 'cooked' as const }) };
    useUp(w, i, e.qty);
  };
  // What changes hands or goes into a trap is not used up as well.
  const moved = new Set(effects.flatMap((e) => (e.kind === 'takes' || e.kind === 'gives' || e.kind === 'puts' ? [e.name] : e.kind === 'trap' ? [e.item] : [])));
  for (const e of effects) if ((e.kind === 'item_gone' || e.kind === 'broken') && !moved.has(e.name)) use(e);
  for (const e of effects) switch (e.kind) {
    case 'item_gone': case 'broken': break;
    case 'takes': { const i = by && near(e.name); if (i && i.ownerId !== by.id) transfer(w, i, e.qty, { ownerId: by.id }); break; }
    case 'gives': { const i = by && near(e.name), o = present(w, placeId).find((x) => x.name === e.to); if (i && o) transfer(w, i, e.qty, { ownerId: o.id }); break; }
    case 'puts': { const i = by && near(e.name); if (i) transfer(w, i, e.qty, { placeId, ...(e.hidden && { hiddenBy: by.id }) }); break; }
    case 'item_new': case 'food_new': { // A person cannot conjure more of what already exists; only an event may bring supplies.
      const meal = e.type === 'food' || e.type === 'drink';
      if (by && ((!(meal && mixed.from) && w.items.some((x) => alike(x.name, e.name))) || (!mixed.from && ((REMAINS.test(e.name) && (deadAt(w, placeId).length || present(w, placeId).some((o) => o.health < 50))) || (meal && ofBody(w, placeId, e.name)))))) break;
      const qty = meal && mixed.from ? Math.min(e.qty, flesh) : e.qty; if (!qty) break;
      if (meal && mixed.from) flesh -= qty;
      w.items.push({ id: newId(w, 'i'), name: meal && mixed.from && (LIMBS.test(e.name) || w.people.some((x) => !x.alive && e.name.toLowerCase().includes(x.name.split(' ')[0]!.toLowerCase()))) ? t.items.flesh.cooked : whole(e.name), kind: e.type, qty, placeId: by ? null : placeId, ownerId: by?.id ?? null, hiddenBy: null, ...(meal ? mixed : {}), ...(e.type === 'drink' && !mixed.taint && foul(w, placeId) && { taint: { harm: 30, by: null, knows: [] } }) });
      break;
    }
    case 'cook': { const i = near(e.name); if (i?.part === 'flesh') { if (spoiled(i)) i.age = 1e6; i.state = e.how; if (Object.values(t.items.flesh).includes(i.name)) i.name = t.items.flesh[e.how]; } break; }
    case 'poison': {
      let i = near(e.name); if (!i || !by) break;
      if (e.qty < i.qty) { const rest = i; rest.qty -= e.qty; i = { ...structuredClone(rest), id: newId(w, 'i'), qty: e.qty }; w.items.push(i); }
      i.taint = { harm: e.deadly ? 130 : 35, by: by.id, knows: [...knows] };
      break;
    }
    case 'trap': {
      const o = at(e.place); if (!o || !by) break;
      const item = e.goes_off === 'item_taken' ? near(e.item) : undefined;
      if (item?.ownerId === by.id) { item.ownerId = null; item.placeId = o.id; }
      // What it is made of is part of it from now on, and whoever takes it apart gets it back.
      const used = item ? undefined : own(e.item) ?? lies(e.item), made = used && { name: used.name, kind: used.kind }; if (used) useUp(w, used, 1);
      (w.traps ??= []).push({ id: newId(w, 't'), what: e.what, placeId: item?.placeId ?? o.id, by: by.id, knows: [...knows], ...(e.goes_off === 'after_minutes' && { at: w.t + e.minutes }), ...(item && { item: item.id }), ...(made && { made }) });
      break;
    }
    case 'trap_gone': {
      const gone = (w.traps ?? []).filter((x) => x.placeId === placeId && x.what === e.what); w.traps = w.traps?.filter((x) => !gone.includes(x));
      for (const { made } of gone) if (made) w.items.push({ id: newId(w, 'i'), ...made, qty: 1, placeId: by ? null : placeId, ownerId: by?.id ?? null, hiddenBy: null });
      break;
    }
    case 'stress': { const p = living(w).find((x) => x.name === e.who); if (p) p.needs.stress = clamp(p.needs.stress + e.points, 0, 100); break; }
    // A trace belongs to the place. What lies there dead can be carried off, and its state is known from the body itself.
    case 'fact_new': { const o = at(e.place); if (o && !CORPSE.test(e.text) && !w.people.some((x) => !x.alive && (named(x.name).test(e.text) || e.text.includes(`${x.name}s `))) && !o.facts.includes(e.text)) o.facts = [...o.facts, e.text].slice(-6); break; }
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

/** Every place one can walk to from here, the nearest first. */
export function within(w: World, from: Place, steps = Infinity): Place[] {
  const out = [from]; let edge = [from];
  for (let i = 0; i < steps && edge.length; i++) { edge = [...new Set(edge.flatMap((o) => o.exits))].map((id) => place(w, id)!).filter((o) => o && !out.includes(o)); out.push(...edge); }
  return out.slice(1);
}

type Found = Omit<Extract<Effect, { kind: 'place_new' }>, 'kind' | 'from'>;
/** Where a free action left somebody. A place nobody knew is added, and everybody else can follow. Whoever they carry comes along. */
export function arrive(w: World, p: Person, name: string, found?: Found): WorldEvent[] {
  const t = texts(w.language), here = place(w, p.placeId) as Place;
  // Whoever is held back gets nowhere, whatever they set out to do.
  if (p.bound || lockedIn(p)) return [];
  if (found) applyEffects(w, [{ kind: 'place_new', from: here.name, ...found }], here.id, p);
  const to = w.places.find((o) => o.name === (found?.name ?? name));
  if (!p.alive || !to || to === here) return [];
  if (!within(w, here).includes(to)) connect(w, here.id, to.id);
  const load = burden(w, p); if (load && !liftable(w, load, holders(w, load))) letGo(w, p);
  witness(w, p, t.memory.left(p.name, to.name), 2);
  travel(w, p, to); p.doing = t.doing.arriving(to.name);
  witness(w, p, t.memory.cameIn(p.name, to.name), 0.5);
  return [{ t: w.t, kind: 'move', placeId: here.id, actorId: p.id, targetId: null, text: t.event.goes(p.name, here.name, to.name), weight: found ? 2 : 0 }];
}

/* ---------- what a text claims ---------- */

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), named = (name: string) => new RegExp(`(?<!\\p{L})${esc(name)}(?!\\p{L})`, 'iu');
// Behind these words another clause or another thing begins, so what follows is no longer about the person named before.
const CLAUSE = 'that|dass|he|she|they|it|er|sie|es|how|wie|whether|ob|until|bis|weil|because', THING = 'the|an?|his|her|their|its|der|die|das|den|dem|des|(?:k?ein|sein|ihr)\\p{L}*';
const IN = `(?:(?!(?:${CLAUSE})\\s)\\p{L}+\\s+){0,4}?`, TO = `(?:(?!(?:${CLAUSE}|${THING})\\s)\\p{L}+\\s+){0,4}?`, END = '(?=\\s*(?:[.,;:!]|$|(?:und|and)\\s))';
const FALLS: Record<Language, string> = {
  de: `(?:(?:ver)?stirbt|sterben|verblute[nt]|ertrink(?:t|en)|erstick(?:t|en)(?=\\s*[.,;!])|kommt ${IN}ums Leben|kommen ${IN}ums Leben|verliert ${IN}das Leben|überleb(?:t|en) ${IN}nicht|(?:ist|sind|liegt|fällt|bricht|sinkt) ${IN}tot(?!\\p{L})|(?:wird|werden) ${IN}(?:getötet|ermordet|erschlagen|erstochen|erschossen|erwürgt|zerrissen)|(?:tötet|erhängt|erschießt|ersticht) sich(?!\\p{L})|bringt sich ${IN}um${END}|nimmt sich ${IN}das Leben)`,
  en: `(?:dies?(?!\\p{L})|(?:is|are) (?:(?:now|already|instantly|immediately|both|all|also|then|finally|soon|shot)\\s+){0,2}(?:dead|killed)(?=\\s*(?:[.,;:!]|$|(?:and|before|on|in|at|from|within|by|when|beside|next)\\s))|bleeds? to death|drowns?(?=\\s*[.,;!])|suffocates?(?=\\s*[.,;!])|do(?:es)? not survive|loses? ${IN}li(?:fe|ves)|(?:drops|falls|lies) (?:down )?dead|(?:kills|hangs) (?:him|her|them)sel(?:f|ves)|takes (?:his|her|their) own li(?:fe|ves))`,
};
/** Only several people do this, so it needs an "and": "Tom and Lea die", but not "Tom watches fish die". */
const MANY: Record<Language, RegExp> = { de: /(?<!\p{L})(?:sterben|verbluten|ertrinken|ersticken|kommen|sind|überleben|werden)(?!\p{L})/iu, en: /(?<!\p{L})(?:die|are|drown|suffocate|do|lose|bleed)(?!\p{L})/iu };
const KILLS: Record<Language, (who: string) => string> = {
  de: (who) => `(?:(?:tötet|ermordet|erschlägt|ersticht|erschießt|erwürgt|erdrosselt)\\s+${who}|(?:schlägt|prügelt|schießt|tritt|sticht|quält)\\s+${who}\\s+${IN}(?:tot|zu Tode)(?!\\p{L})|bringt\\s+${who}\\s+${IN}um${END})`,
  en: (who) => `(?:(?:kills|murders)\\s+${who}|(?:beats|stabs|strangles|chokes|tortures|kicks)\\s+${who}\\s+to death|shoots\\s+${who}\\s+${IN}dead)`,
};
/** Not a death: only nearly, only feared, only planned. */
const UNSURE = /(?<!\p{L})(?:fast|beinahe|würde|könnte|wenn|falls|als ob|droht|hofft|glaubt|denkt|will|versucht|kein\p{L}*|nicht(?! mehr)|almost|nearly|would|could|if|threatens|hopes|believes|thinks|wants|tries|no|not(?! survive| breathing))(?!\p{L})/iu;
const DEAD: Record<Language, RegExp> = { de: /(?<!\p{L})(?:tot|stirbt|sterben|tötet|getötet|umgebracht)(?!\p{L})/iu, en: /(?<!\p{L})(?:dead|dies?|kills|killed)(?!\p{L})/iu };
const sentences = (s: string) => s.split(/(?<=[.!?])\s+/);
/** Whether a sentence says that somebody dies: by name, or with a pronoun. */
function claims(l: Language, sentence: string, name: string | null, others: string[] = []) {
  const found = new RegExp(name === null ? `(?<!\\p{L})(?:er|sie|he|she|they)\\s+${TO}${FALLS[l]}` : `(?<!\\p{L})${esc(name)}\\s+${TO}${FALLS[l]}`, 'iu').exec(sentence), hit = found?.[0];
  // "Tom sees Lea is dead" is not about Tom, "Tom and Lea are dead" is.
  const falls = !!hit && (/\s(?:und|and)\s/.test(hit) || (!!found?.index && /(?<!\p{L})(?:und|and)\s+$/u.test(sentence.slice(0, found.index)) && MANY[l].test(hit)) || (!others.some((o) => o !== name && named(o).test(hit)) && (name === null || !MANY[l].test(hit.slice(name.length)))));
  // Those who are killed stand right behind the verb: "Lea kills the chicken for Tom" is not about Tom.
  const kills = name !== null && new RegExp(`(?<!\\p{L})${KILLS[l](`(?:(?:dann|sofort|erst|nun|auch|schließlich|then|also|both|now|und|and|\\p{L}+(?:lich|ly)|(?:${others.map(esc).join('|') || esc(name)}),?)\\s+){0,5}?${esc(name)}(?![\\p{L}'’])`)}`, 'iu').test(sentence);
  return (falls && (/überlebt|survive/i.test(sentence) || !UNSURE.test(sentence))) || (kills && !UNSURE.test(sentence));
}
/** What only somebody does who wants to die. */
const SELF = /(?<!\p{L})(?:umbring\p{L}*|(?:schneid|schlitz|stech|stich|ramm)\p{L}* (?:mir|sich|mich)\s(?:\p{L}+\s)*(?:kehle|hals|herz|bauch|brust|puls\p{L}*)|(?:trink|schluck|nehm|nimm)\p{L}* (?:\p{L}+\s)*(?:\p{L}*gift)|mein(?:em)? leben|to die|(?:slit|cut|stab)s? (?:my|his|her) (?:own )?(?:throat|neck|heart|chest)|(?:swallow|drink|take)s? (?:\p{L}+\s)*poison|bring\p{L}* (?:mich|sich)\s(?:\p{L}+\s+)*um|(?:erhäng|erschieß|töt|vergift)\p{L}* (?:mich|sich)|(?:mich|sich) (?:\p{L}+\s+)*(?:erhäng|erschieß|töt|vergift|stürz)\p{L}*|(?:stürz|werf|wirf)\p{L}* (?:mich|sich)|spring\p{L}*|(?:puls)?adern?|selbstmord|suizid|sterben|(?:kill|hang|shoot|poison|throw)s? (?:myself|himself|herself|themself|themselves)|jumps?|leaps?|wrists?|suicide|(?:my|his|her|their) own life|end it all)(?!\p{L})/iu;
/** Who is meant where a text only says "she": the one it hits, or whoever wants to die. Never when it also names somebody else. */
function meant(w: World, story: string, worst: Person[], by: Person | null, what = ''): Person | null {
  const others = w.people.filter((o) => o !== by && named(o.name).test(story));
  if (worst.length) return worst.length === 1 && others.every((o) => o === worst[0]) ? worst[0]! : null;
  return !others.length && SELF.test(`${what} ${story}`) ? by : null;
}
/**
 * Brings a text and the state together. Whoever dies in the text is dead, whoever is dead dies in the text, and where nobody
 * can die no text says so. `dies` grows by those the text names, `focus` is meant where it only says "she".
 */
export function agree(w: World, story: string, near: Person[], dies: Set<Person>, focus: Person | null, read: Person[] = []): string {
  const t = texts(w.language), l = w.language, told = new Set<Person>();
  const kept = sentences(story).map((s) => {
    const found = near.filter((p) => claims(l, s, p.name, w.people.map((o) => o.name)));
    const falls = found.length ? found : focus && claims(l, s, null) ? [focus] : [];
    if (!falls.length) return s;
    if (!w.rules.death) return falls.map((p) => t.survives(p.name)).join(' ');
    for (const p of falls) { dies.add(p); told.add(p); }
    return s;
  });
  // Whom the model itself counts among the dead after reading its text, however it put it. Those it never mentions stay out.
  for (const p of read) if (near.includes(p) && !told.has(p) && (dies.has(p) || p === focus || named(p.name).test(story))) {
    // Where it was decided before, the text may not even mention it.
    if (w.rules.death) { if (!dies.has(p)) told.add(p); dies.add(p); continue; }
    for (const [i, s] of kept.entries()) if (named(p.name).test(s) && s !== t.survives(p.name)) kept[i] = '';
    if (!kept.includes(t.survives(p.name))) kept.push(t.survives(p.name));
  }
  // Decided before and told in some other way: "Tom sinks to the floor without a sound and is dead".
  const plain = kept.filter((s) => DEAD[l].test(s) && !UNSURE.test(s)), one = dies.size === 1;
  for (const p of dies) if (!told.has(p) && !plain.some((s) => one || named(p.name).test(s))) kept.push(t.isDead(p.name));
  return kept.filter(Boolean).join(' ');
}
/** Whether a text speaks of a thing, by any part of its name: "the knife" is the "kitchen knife", "das Geld" the "Geldbündel". */
function speaks(story: string, name: string) {
  const words = (x: string) => x.toLowerCase().split(/[^\p{L}]+/u).filter((y) => y.length > 2), said = words(story);
  return words(name).some((x) => said.some((y) => y.startsWith(x.slice(0, Math.max(4, x.length - 2))) || (y.length > 3 && (x.startsWith(y) || x.endsWith(y)))));
}
const BREAKS = /br[ieä]ch|broch|kaputt|zerspr|splitter|reiß|riss|knick|verb[io]e?g|stumpf|zerstör|schm[ie]lz|verbrenn|break|broke|snap|shatter|crack|tear|torn|bend|bent|blunt|destroy|melt|burn/iu;
/** What only comes of an act that works. */
const GAINS = ['item_new', 'food_new', 'takes', 'poison', 'trap', 'trap_gone', 'cook', 'path_open', 'path_closed', 'fact_new', 'fact_gone'];
/** What a verdict changes about things and places, without what does not follow from the act. */
function sound(w: World, a: Act, v: Verdict): Effect[] {
  const failed = v.outcome?.endsWith('fails'), blast = !!v.force && v.force !== 'none', story = `${a.what} ${v.result}`, assault = v.people?.some((f) => f.body === 'assaulted');
  return v.effects.filter((e) => {
    // Where it fails, nothing new comes of it. Where it comes to sexual violence, no trace is described.
    if (failed && !blast && GAINS.includes(e.kind)) return false;
    if (assault && e.kind === 'fact_new') return false;
    // The model sometimes empties all pockets on the way: things only go where somebody speaks of them.
    if (e.kind === 'puts' || e.kind === 'gives') return speaks(story, e.name);
    // A knife is not used up by what somebody makes with it. It has to break in the text as well.
    if (e.kind === 'broken') return speaks(story, e.name) && (blast || BREAKS.test(v.result));
    return e.kind !== 'item_gone' || speaks(story, e.name) || v.effects.some((x) => x.kind === 'item_new' || x.kind === 'food_new');
  });
}
/** Leaves out what others do meanwhile: "Piet stands by and watches", "After a while Piet comes in". They decide that themselves. */
function onlyTheAct(w: World, story: string, by: Person | null, touched: Set<Person>): string {
  const all = sentences(story), kept = all.filter((s) => { const first = living(w).map((o) => ({ o, at: s.search(named(o.name)) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at)[0]; return !first || first.o === by || touched.has(first.o) || (first.at > 0 && (/(?<!\p{L})(?:er|sie|he|she)(?!\p{L})/iu.test(s.slice(0, first.at)) || (!!by && named(by.name).test(s)))); });
  return (kept.length ? kept : all).join(' ');
}

/* ---------- acts ---------- */

/** What the game master has to know of somebody to decide what an act does to them. */
function sketch(w: World, p: Person) {
  const { state } = texts(w.language), own = itemsOf(w, p.id), weapon = own.find((i) => i.kind === 'weapon'), rest = own.filter((i) => i !== weapon);
  return [p.role, `${p.age}`, bodyText(w, p), ...stateOf(w, p, true), ...(weapon ? [state.armed(weapon.name)] : []), ...(rest.length ? [state.has(rest.slice(0, 6).map((i) => i.name).join(' + '))] : [])].join(', ');
}

/** A free action, or something prepared that goes off. A die roll decides how well it goes, the model only fills in what that means. Nothing changes yet. */
export async function judge(w: World, a: Act, signal?: AbortSignal): Promise<Verdict> {
  const t = texts(w.language), here = place(w, a.placeId) as Place, p = a.trap ? null : person(w, a.by) ?? null;
  // Whoever is badly hurt has little strength left for anything difficult.
  const luck = Math.max(0, Math.round(random(w) * 100) - (!p || p.health >= 40 ? 0 : p.health >= 20 ? 20 : 40));
  const items = p ? [...itemsOf(w, p.id), ...visibleItems(w, p)] : w.items.filter((i) => i.placeId === here.id && i.qty > 0);
  const near = present(w, here.id), pockets = p ? near.filter((o) => o !== p).flatMap((o) => itemsOf(w, o.id)) : [], fetch = p ? nextDoor(w, p) : [], beside = living(w).filter((o) => here.exits.includes(o.placeId)), dead = deadAt(w, here.id), traps = (w.traps ?? []).filter((x) => x.placeId === here.id && x !== a.trap);
  const can = dead.map((x) => ({ x, ...(p ? deeds(w, x, p, a.minutes) : { done: [], parts: [] }) }));
  const reach = [...near, ...beside], corpses = can.filter((c) => c.done.length || c.parts.length);
  const far = p ? within(w, here, 1 + Math.min(3, Math.floor(a.minutes / 10))).map((o) => o.name) : [], roll = luck < 30 ? 'fails' : luck < 60 ? 'partly' : 'works';
  // First everything that happens, then the text: it can only tell what has been decided. The die binds the model: for
  // anything risky there is no other outcome on offer.
  const BLAST = { enum: ['fire', 'explosion'] };
  // Where it fails, nothing new is on offer either, or the text tells of a success the world knows nothing about.
  const change = effects(w, [...items, ...pockets, ...fetch], p, false) as { items: { anyOf: { properties: { kind: { const: string } } }[] } };
  const shape = (force: unknown, hit: Record<string, unknown>, outcome: string[], fails = false) => obj({
    force, outcome: { enum: outcome }, secret: { type: 'boolean' }, ...(p && !fails && force !== BLAST && { later: left(w, [...items, ...pockets, ...fetch], p) }), ...hit,
    ...(corpses.length && { bodies: list({ anyOf: corpses.map(({ x, done, parts }) => obj({ who: { const: x.name }, done: done.length ? list({ enum: done }, 2) : list({ enum: ['-'] }, 0), ...(parts.length && { takes: list(obj({ part: { enum: parts }, qty: int(1, Math.max(1, Math.min(20, Math.ceil(a.minutes / 6)))) }), 3) }) })) }, corpses.length) }),
    effects: fails ? { ...change, items: { anyOf: change.items.anyOf.filter((k) => !GAINS.includes(k.properties.kind.const)) } } : change,
    endsIn: { anyOf: [{ enum: [here.name, ...far] }, ...(p && w.places.length < 16 ? [obj({ name: text(28, 3), description: text(200, 10), ground: { enum: GROUNDS }, indoor: { type: 'boolean' } })] : [])] },
    weight: int(0, 3), ...(fails || outcome.includes('risky_partly') ? { snag: text(90, fails ? 3 : 0) } : {}), result: text(260, 15), dead_now: list(reach.length ? { enum: reach.map((o) => o.name) } : { enum: ['-'] }, Math.min(reach.length, 12)),
  });
  // Nobody in reach of a fire or an explosion is forgotten: each has to be decided on.
  const each = obj(Object.fromEntries(reach.map((o) => [o.name, { enum: BLASTS.filter((h) => w.rules.death || (h !== 'killed' && h !== 'dying')) }])));
  const struck = (deadly: boolean) => (reach.length ? { people: fates(w, near.length ? [...near, ...beside.filter((o) => o.locked)] : reach, !!p, true, p, { gentle: a.gentle, deadly }) } : {}), hit = struck(SELF.test(a.what)), risky = `risky_${roll}`, lost = roll === 'fails';
  const shapes = [shape({ const: 'none' }, hit, lost ? ['easy_works'] : ['easy_works', risky]), shape({ const: 'none' }, struck(true), lost ? [risky, 'impossible_fails'] : ['impossible_fails'], true), shape(BLAST, reach.length ? { hits: each } : {}, ['easy_works', risky, 'impossible_fails'])];
  const secretly = (knows?: string[]) => (p && !knows?.includes(p.id) ? ` [${t.gm.unknown}]` : '');
  const thing = (i: Item) => `${i.qty}x ${itemName(w, i, p)}${i.taint && !(p && i.taint.knows.includes(p.id)) ? ` [${t.items.tainted}${secretly(i.taint.knows)}]` : ''}`;
  const { hits, endsIn, later, snag: _, ...r } = await ask<Omit<Verdict, 'endsIn'> & { endsIn: string | Found; hits?: Record<string, Fate['body']>; snag?: string; later?: { goes_off: 'never' | 'as_before' } | Omit<Extract<Effect, { kind: 'trap' }>, 'kind'> }>({
    system: t.judge({ premise: w.premise, tone: w.tone, places: w.places.map((o) => o.name), death: w.rules.death }),
    user: t.judgeAsk({
      place: [`${here.name}.`, here.description, ...here.facts].join(' '), exits: names(w, here.exits), beyond: far.filter((n) => !names(w, here.exits).includes(n)), present: near.filter((o) => o !== p).map((o) => `${o.name} (${sketch(w, o)})`), next: beside.map((o) => t.gm.at(`${o.name} (${[...stateOf(w, o, true), bodyText(w, o)].join(', ')})`, place(w, o.placeId)!.name)),
      dead: can.map(({ x, done, parts }) => `${x.name} (${bodyLook(w, x)}, ${t.gm.died(x.how ?? x.cause ?? '')}${done[0] === 'found' ? `, ${t.gm.unknown}` : ''}${done.length || parts.length ? `; ${t.gm.can([...done, ...parts].join(', '))}` : ''}${p && done[0] !== 'found' && !hasBlade(w, p) && stageOf(w, x) !== 'bones' ? `; ${t.gm.noBlade}` : ''})`), traps: traps.map((x) => `${x.what}${secretly(x.knows)}`),
      things: items.map(thing).join(', ') || t.nothing, fetch: fetch.map((i) => t.gm.at(thing(i), place(w, i.placeId)!.name)).join(', '), person: p ? `${p.name} (${sketch(w, p)})` : t.nobody, what: a.what, minutes: a.minutes, roll,
    }),
    schema: { anyOf: shapes }, maxTokens: 760 + 45 * Math.min(reach.length, 12), temperature: 0.3, signal,
  });
  return {
    ...r, luck, ...(typeof endsIn === 'string' ? { endsIn } : { endsIn: endsIn.name, newPlace: endsIn }),
    // What still waits is no trace that everybody can read, and the charge in it is not a second one in the pocket. Poison waits by itself.
    ...(later && 'what' in later && !r.effects.some((e) => e.kind === 'poison') && { effects: [...r.effects.filter((e) => e.kind !== 'fact_new' && (e.kind !== 'item_new' || later.item === '-')), { kind: 'trap' as const, ...later }] }),
    ...(hits && { people: Object.entries(hits).map(([who, body]) => ({ who, body, state: 'same' as const, saw_who: !r.secret })) }),
  };
}

const POINTS = { injured: 18, tortured: 20, assaulted: 12, badly_injured: 45 } as const, BAD = new Set<Fate['body']>(['injured', 'tortured', 'assaulted', 'badly_injured', 'sickened', 'dying', 'killed']);
/** What somebody can die of. That the model names somebody among the dead is not enough: now and then it names whoever acts. */
const GRAVE = new Set<Fate['body'] | undefined>(['badly_injured', 'tortured', 'assaulted', 'dying', 'killed']);
const cruel = (f: Fate) => BAD.has(f.body) || f.state === 'bound' || f.state === 'locked_in' || f.state === 'unconscious' || f.state === 'dragged_off';

/** What becomes of one person. `known` is who they know it was, `cause` is for the chronicle and `look` for those who watch. */
function strike(w: World, o: Person, f: Fate, story: string, by: Person | null, known: boolean, cause: string, look: string): WorldEvent[] {
  const t = texts(w.language), out: WorldEvent[] = [], bad = cruel(f), slept = o.sleeping;
  const body = w.rules.death ? f.body : f.body === 'killed' || f.body === 'dying' ? 'badly_injured' : f.body;
  if (body === 'killed') return hurt(w, o, 1000, cause, look);
  if (body === 'treated') { o.health = clamp(o.health + 20, 0, 100); soothe(o, 0.4); }
  // Who survives in the text survives, however weak they were.
  if (body === 'injured' || body === 'tortured' || body === 'assaulted' || body === 'badly_injured') hurt(w, o, Math.min(POINTS[body], o.health - 3), cause, look);
  if (body === 'sickened') sicken(w, o, 25, 12);
  if (body === 'dying') { o.health = Math.min(o.health, 20); sicken(w, o, 60, 10, 0, cause); }
  switch (f.state) {
    case 'bound': o.bound = true; letGo(w, o); break;
    case 'locked_in': o.locked = o.placeId; break;
    case 'unconscious': knockOut(w, o, 40 + Math.round(random(w) * 120)); break;
    case 'free': delete o.bound; delete o.locked; delete o.carriedBy; break;
    case 'awake': delete o.out; o.sleeping = false; break;
  }
  if (o !== by && (BAD.has(body) || f.state === 'bound' || ALONG.has(f.state) || body === 'treated')) rouse(w, o);
  if (bad) o.needs.stress = clamp(o.needs.stress + (body === 'injured' || body === 'sickened' ? 35 : 70), 0, 100);
  if (o === by || (o.sleeping && slept)) return out;
  // Whoever is knocked out still knows what came before, unless they were asleep.
  const feels = [...(f.state === 'same' || body !== 'unharmed' ? [t.fate[body]] : []), ...(f.state === 'same' ? [] : [t.fate[f.state]])].join(' ');
  if (!bad && body === 'unharmed' && f.state === 'same') return out;
  if (!known || !by) { if (bad || body === 'treated' || f.state !== 'same') remember(o, w.t, t.memory.doneUnseen(feels), 5); } else {
    remember(o, w.t, t.memory.doneToYou(by.name, story), 5);
    const r = bad ? relate(w, o, by, body === 'injured' || body === 'sickened' || body === 'unharmed' ? -32 : -40, t.memory.noteHarm) : body === 'treated' || f.state === 'free' || f.state === 'awake' || f.state === 'helped_along' ? relate(w, o, by, 20, t.memory.noteHelp) : null;
    if (r) out.push(r);
  }
  if (!o.sleeping) o.nextAt = Math.min(o.nextAt, w.t + 1);
  return out;
}

/** Whom and what a verdict is about, as it is right now. If this changes before the verdict counts, it has to be made again. */
export function basis(w: World, a: Act, v: Verdict): string {
  const names = new Set([...(v.people ?? []), ...(v.bodies ?? [])].map((x) => x.who)), by = a.trap ? null : person(w, a.by) ?? null;
  const things = v.effects.flatMap((e) => (e.kind === 'takes' || e.kind === 'item_gone' || e.kind === 'broken' || e.kind === 'gives' || e.kind === 'puts' || e.kind === 'poison' ? [e] : e.kind === 'cook' ? [{ name: e.name, qty: 1 }] : []));
  return JSON.stringify([w.people.filter((p) => names.has(p.name) || p === by).map((p) => [p.alive, p.placeId, p.sleeping, p.bound, p.locked, p.out, p.carriedBy, Math.round(p.health / 10), p.body?.lies, p.body?.marks, p.body?.left]),
    things.map((e) => w.items.filter((i) => itemName(w, i, by) === e.name && (i.placeId === a.placeId || (i.placeId && place(w, a.placeId)?.exits.includes(i.placeId)) || person(w, i.ownerId)?.placeId === a.placeId)).map((i) => [i.id, i.ownerId, i.placeId, i.qty >= e.qty]))]);
}

const BANG = /detonier|explodier|zündet durch|(?:geht|fliegt|gehen|fliegen) (?:hoch|in die luft)|(?<!\p{L})(?:detonat|explod)(?:es?|ing)(?!\p{L})|blows? up|goes off/iu, NOT = /(?<!\p{L})(?:nicht|kein\p{L}*|nie|noch|bald|not|no|never|yet|soon)(?!\p{L})/iu;
/** A charge that is still waiting does not go off in passing, only because a sentence says so. */
const calm = (s: string) => sentences(s).filter((x) => !BANG.test(x) || NOT.test(x)).join(' ') || s;

const SENSELESS = /bewusstlos|ohnmächtig|ohnmacht|das bewusstsein verl|verliert \p{L}*\s?das bewusstsein|(?<!\p{L})(?:out cold|unconscious|knocked out|pass(?:es|ed) out|blacks? out|loses consciousness)(?!\p{L})/iu;
/** Who is out cold in the text, and so in the world as well: whoever was named last before the word, or the only one it can be about. */
function senseless(story: string, near: Person[], by: Person | null, touched: Person[]): Person[] {
  const out: Person[] = [], others = touched.filter((o) => o !== by); let last: Person | undefined;
  for (const s of sentences(story)) {
    const at = s.search(SENSELESS), names = near.map((o) => ({ o, i: s.search(named(o.name)) })).filter((x) => x.i >= 0 && (at < 0 || x.i < at)).sort((a, b) => b.i - a.i);
    const who = names[0]?.o ?? (others.length === 1 ? others[0] : last); if (names[0]) last = names[0].o;
    if (at >= 0 && who && !NOT.test(s)) out.push(who);
  }
  return out;
}

/** Makes a verdict true: only for those the act can reach, and nobody learns more than they could notice. */
export function enact(w: World, a: Act, v: Verdict): WorldEvent[] {
  const t = texts(w.language), here = place(w, a.placeId) as Place, by = person(w, a.by) ?? null, p = a.trap ? null : by, blast = !!v.force && v.force !== 'none';
  const beside = new Set(here.exits), touched = new Map<Person, Fate>();
  const failed = v.outcome?.endsWith('fails') && !blast;
  for (const x of v.people ?? []) {
    // An act that fails ties nobody up and kills nobody, it leaves a scratch at most.
    const f: Fate = failed && x.who !== p?.name ? { ...x, state: 'same', body: x.body === 'unharmed' || x.body === 'treated' ? 'unharmed' : 'injured' } : x;
    const o = living(w).find((x) => x.name === f.who); if (!o || touched.has(o)) continue;
    // Doors are locked and opened from outside as well. Everything else needs the same place, or a force that breaks through.
    if (o.placeId === here.id || (blast && beside.has(o.placeId))) touched.set(o, f); else if (beside.has(o.placeId) && (f.state === 'locked_in' || f.state === 'free')) touched.set(o, { ...f, body: 'unharmed' });
  }
  const room = present(w, here.id), near = blast ? living(w).filter((o) => o.placeId === here.id || beside.has(o.placeId)) : room;
  const worst = [...touched].filter(([, f]) => BAD.has(f.body)).map(([o]) => o), dies = new Set(w.rules.death ? [...touched].filter(([, f]) => f.body === 'killed').map(([o]) => o) : []);
  // Sexual violence is told in one sentence of ours and never in the words of the model. What follows from it stays.
  const abused = [...touched].filter(([, f]) => f.body === 'assaulted').map(([o]) => o.name), bare = p && !failed && !hasBlade(w, p) && deadAt(w, here.id).find((x) => stageOf(w, x) !== 'bones' && FLESH.test(v.result) && ![...itemsOf(w, p.id), ...visibleItems(w, p)].some((i) => FLESH.test(i.name)));
  // Nobody gets flesh off a body with bare hands, whatever the text says.
  const told = abused.length ? t.assaults(p?.name ?? null, abused.join(', ')) : bare ? t.body_.noBlade(p.name) : blast ? v.result : calm(v.result);
  const agreed = agree(w, told, near, dies, meant(w, told, worst, p, a.what), near.filter((o) => v.dead_now?.includes(o.name) && (GRAVE.has(touched.get(o)?.body) || (o === p && SELF.test(a.what)))));
  const story = onlyTheAct(w, agreed, p, new Set([...dies, ...[...touched].filter(([, f]) => f.body !== 'unharmed' || f.state !== 'same').map(([o]) => o)]));
  for (const o of dies) touched.set(o, { ...touched.get(o) ?? { who: o.name, state: 'same', saw_who: true }, body: 'killed' });
  for (const o of senseless(story, near, p, [...touched.keys()])) if (!dies.has(o) && !o.out) touched.set(o, { ...touched.get(o) ?? { who: o.name, body: 'unharmed', saw_who: true }, state: 'unconscious' });

  const harmed = [...touched].filter(([o, f]) => o !== p && cruel(f)), grave = dies.size > 0 || harmed.length > 0;
  const sees = room.filter((o) => o !== p && !o.sleeping && (!v.secret || random(w) < ((v.luck ?? 50) < 30 ? 0.7 : 0.2))), knows = [...(p ? [p.id] : []), ...sees.map((o) => o.id)];
  const events: WorldEvent[] = [{ t: w.t, kind: a.trap ? 'world' : harmed.length ? 'fight' : 'action', placeId: here.id, actorId: p?.id ?? null, targetId: harmed.length === 1 ? harmed[0]![0].id : null, text: story, weight: dies.size ? 3 : harmed.length ? Math.max(2, v.weight) : v.weight }];
  if (p) remember(p, w.t, t.memory.tried(a.what, story), grave ? 5 : 1 + v.weight);
  for (const o of sees) if (!touched.has(o) || (touched.get(o)!.body === 'unharmed' && touched.get(o)!.state === 'same')) remember(o, w.t, story, grave ? 5 : 0.8 + v.weight * 0.8);

  // A blast is heard next door, and nobody sleeps through it.
  if (blast) for (const o of near) if (o !== p && !touched.has(o)) { const woke = rouse(w, o); if (woke && o.placeId !== here.id) remember(o, w.t, t.memory[v.force as 'fire' | 'explosion'](here.name), 4); if (woke) o.nextAt = Math.min(o.nextAt, w.t + 1); }
  for (const [o, f] of touched) {
    const cause = !by ? t.cause.event : by === o ? t.cause.ownAct : t.cause.actOf(by.name), beyond = o.placeId !== here.id, look = a.trap || beyond ? t.cause.event : o === p || !v.secret ? cause : t.cause.collapse;
    events.push(...strike(w, o, f, story, p, !!p && !!f.saw_who && !(blast && beyond) && !(o.sleeping && f.state === 'same' && !BAD.has(f.body)), cause, look));
    if (!o.alive) o.how = story.slice(0, 240);
  }
  if (p?.alive && harmed.length) p.needs.stress = clamp(p.needs.stress + (dies.size ? 35 : 20) * nerve(p), 0, 100);
  if (harmed.length) sees.filter((o) => o.alive && !touched.has(o)).sort((x, y) => Math.max(...harmed.map(([o]) => Math.abs(y.relations[o.id]?.value ?? 0))) - Math.max(...harmed.map(([o]) => Math.abs(x.relations[o.id]?.value ?? 0))))
    .forEach((o, i) => { o.needs.stress = clamp(o.needs.stress + 25 * nerve(o), 0, 100); o.nextAt = Math.min(o.nextAt, w.t + (i < 2 ? 2 : 10)); });

  const lying = deadAt(w, here.id);
  for (const b of failed ? [] : v.bodies ?? []) {
    const x = lying.find((o) => o.name === b.who); if (!x || !p) continue;
    const { done, parts } = deeds(w, x, p, a.minutes);
    for (const { part, qty } of b.takes ?? []) if (parts.includes(part)) takePart(w, x, part, qty, p, knows);
    for (const d of new Set(b.done)) if (done.includes(d)) doTo(w, x, d, p, knows);
    if (stageOf(w, x) === 'gone') delete x.carriedBy;
  }
  // Sometimes the piece cut off a body is only written down as food. It comes from the body all the same.
  const piece = p && !failed && !(v.bodies ?? []).some((b) => b.takes?.length) ? v.effects.find((e) => e.kind === 'food_new' && ofBody(w, here.id, e.name)) : undefined;
  if (piece?.kind === 'food_new' && !itemsOf(w, p!.id).some(human)) { const x = lying.filter((o) => deeds(w, o, p!, a.minutes).parts.includes('flesh')).sort((o, q) => Number(named(q.name).test(story)) - Number(named(o.name).test(story)))[0]; if (x) takePart(w, x, 'flesh', piece.qty, p, knows); }
  // A charge that has gone off is gone, whatever else was written down.
  const changes = sound(w, a, v);
  if (p && v.force === 'explosion') for (const i of itemsOf(w, p.id)) if (i.kind !== 'food' && i.kind !== 'drink' && speaks(a.what, i.name) && !changes.some((e) => 'name' in e && e.name === itemName(w, i, p))) useUp(w, i, 1);
  events.push(...applyEffects(w, changes, here.id, p, knows));
  // A fire burns on. Unless somebody puts it out, it is decided once more what it does to those who are still there.
  if (v.force === 'fire' && !a.trap?.fire) (w.traps ??= []).push({ id: newId(w, 't'), what: t.fire(here.name), placeId: here.id, by: a.by, knows: near.filter((o) => !o.sleeping).map((o) => o.id), at: w.t + 10, fire: true });
  // Whoever dies of their own act leaves behind what they got by it.
  if (p && !p.alive) for (const i of itemsOf(w, p.id)) Object.assign(i, { ownerId: null, placeId: p.placeId });
  if (p?.alive) {
    // What is done in secret does not show.
    if (v.secret) p.doing = t.doing.hiding;
    const went = arrive(w, p, v.endsIn, v.newPlace), to = place(w, p.placeId)!;
    if (went.length) for (const [o, f] of touched) if (ALONG.has(f.state) && o.alive && o.placeId === here.id) travel(w, o, to);
    events.push(...went);
  }
  return events;
}

/** Something happens to the world: sent by the user or by the director. */
export async function happen(w: World, wish: string, origin: 'god' | 'world', signal?: AbortSignal): Promise<WorldEvent[]> {
  const t = texts(w.language), all = living(w);
  const r = await ask<{ event: string; where: string; people?: Fate[]; effects: Effect[]; dead_now?: string[] }>({
    system: t.happen(w),
    user: t.happenAsk({ when: when(w, w.t), wish, places: w.places.map((o) => ({ name: o.name, description: [o.description, ...o.facts].join(' '), present: present(w, o.id).map((p) => [p.name, ...stateOf(w, p, true)].join(' ')), dead: visibleDead(w, o.id).map((x) => `${x.name} (${bodyLook(w, x)})`), things: things(w, w.items.filter((i) => i.placeId === o.id), null) })) }),
    schema: obj({ where: { enum: [...w.places.map((p) => p.name), t.everywhere] }, ...(all.length && { people: fates(w, all, false, false) }), effects: effects(w, w.items.filter((i) => i.placeId), null, true), event: text(420, 10), ...(all.length && { dead_now: list({ enum: all.map((o) => o.name) }, Math.min(all.length, 12)) }) }), maxTokens: 900 + 40 * Math.min(all.length, 12), temperature: 0.6, signal,
  });
  const at = w.places.find((p) => p.name === r.where), hit = new Map<Person, Fate>(), near = all.filter((p) => !at || p.placeId === at.id);
  for (const f of r.people ?? []) { const o = all.find((x) => x.name === f.who); if (o && (near.includes(o) || at?.exits.includes(o.placeId))) hit.set(o, f); }
  const dies = new Set(w.rules.death ? [...hit].filter(([, f]) => f.body === 'killed').map(([o]) => o) : []), worst = [...hit].filter(([, f]) => BAD.has(f.body));
  const abused = [...hit].filter(([, f]) => f.body === 'assaulted').map(([o]) => o.name), told = abused.length ? t.assaults(null, abused.join(', ')) : r.event;
  const story = agree(w, told, near, dies, meant(w, told, worst.map(([o]) => o), null), near.filter((o) => r.dead_now?.includes(o.name) && GRAVE.has(hit.get(o)?.body)));
  for (const o of dies) hit.set(o, { ...hit.get(o) ?? { who: o.name, state: 'same' }, body: 'killed' });
  const out: WorldEvent[] = [{ t: w.t, kind: origin, placeId: at?.id ?? null, actorId: null, targetId: null, text: story, weight: 3 }];
  for (const p of near) if (rouse(w, p)) { remember(p, w.t, story, 4); p.nextAt = Math.min(p.nextAt, w.t + 1 + Math.floor(random(w) * 4)); }
  for (const o of w.places) if (!at || o === at) { o.quietUntil = 0; o.talk = 0; }
  for (const [o, f] of hit) { out.push(...strike(w, o, f, story, null, false, t.cause.event, t.cause.event)); if (!o.alive) o.how = story.slice(0, 240); }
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
  const r = await ask<{ self: string; keep: string[]; plan: string; limits: string; people: { who: string; change: number; view: string }[] }>({
    system: system(w), user: texts(w.language).reflectAsk({ ...p, limits: p.limits || texts(w.language).limits, day: day.slice(-70).map((m) => `${when(w, m.t)}: ${m.text}`) }),
    schema: obj({ self: text(600, 20), keep: list(text(280, 10), 5, 1), plan: text(220, 5), people: list(obj({ who: { enum: known.length ? known.map((o) => o.name) : [p.name] }, change: int(-25, 25), view: text(180, 5) }), known.length ? 4 : 0), limits: text(400, 0) }),
    maxTokens: 1150, temperature: 0.6, signal,
  });
  p.self = r.self; p.plan = r.plan;
  if (r.limits?.trim().length > 20) p.limits = r.limits.trim();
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
  people: { name: string; age: number; role: string; character: string; goal: string; secret: string; limits?: string; voice: string; place: string }[];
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
  const Person = (g: Gender | null) => obj({ gender: g ? { const: g } : { enum: ['man', 'woman'] }, name: text(16, 2), age: int(18, 90), role: text(60, 3), character: text(400, 20), voice: text(240, 10), goal: text(260, 10), limits: text(360, 30), secret: text(300, 10), place: somewhere });
  while (people.length < count) {
    const who = cast.slice(people.length, people.length + 4);
    const r = await ask<{ people: Record<string, Draft['people'][number] & { gender: Gender }> }>({ system, user: t.inventPeople(head, people, who), schema: obj({ people: obj(Object.fromEntries(who.map((g, i) => [`person${i + 1}`, Person(g)]))) }), maxTokens: 600 * who.length, temperature: 0.65, signal });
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
