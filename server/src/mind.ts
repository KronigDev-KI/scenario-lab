/** Everything the model is asked: decide, judge, reflect, direct, narrate and invent scenarios. The words are in i18n. */
import { canTalk, allMoves, lastAt, legalMoves, menu, others, type Move, urgeOf, witness } from './actions.ts';
import { aware, bodyLook, bodyName, burden, type Deed, deadAt, deeds, doTo, foul, hasBlade, helpless, holders, human, itemName, knockOut, letGo, liftable, lockedIn, nerve, type Part, rouse, sicken, smellAt, soothe, spoiled, stageOf, takePart, travel, visibleDead } from './body.ts';
import { type Language, texts } from './i18n/index.ts';
import { doorsOf, handy, hasKey, isKey, type KeySpot, opensBy, putKey, setDoor, ways } from './doors.ts';
import { ailsOf, looksIll } from './ails.ts';
import { APART, conceive, kin, mayCarry, mayLove, miscarry, monthOf, sameBlood, showing } from './family.ts';
import { config } from './config.ts';
import { UserError } from './errors.ts';
import { ask, prose, text, type Schema } from './llm.ts';
import { bloodIn, childrenIn, type Gender, introduced, ofFamily, seats } from './cast.ts';
import { building, buried, fit, furnish, HOUSEHOLD, sensible, SETTINGS, settle, type Setting, type Side } from './map.ts';
import { childlike, grown, improper, minors, sheltered, unfit } from './minors.ts';
import { translate } from './tongue.ts';
import { heed } from './wishes.ts';
import { echoes, enters, EVERY, faithful, languageOf, lockable, LOCKS, namedIn } from './words.ts';
import { type Bond, BONDS, GROUNDS, type Item, FURNITURE, ITEM_KINDS, type ItemKind, type Person, type Place, type Trap, type World, type WorldEvent, clamp, clockOf, connect, dayOf, disconnect, hurt, itemsOf, living, newId, person, place, present, random, relate, remember, transfer, useUp, visibleItems } from './world.ts';

export const obj = (properties: Record<string, unknown>): Schema => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
export const list = (items: unknown, max: number, min = 0) => ({ type: 'array', items, maxItems: max, minItems: min });
export const int = (minimum: number, maximum: number) => ({ type: 'integer', minimum, maximum });

/** The word for a value: one more word than limits. */
const word = (words: string[], limits: number[], v: number) => words[limits.filter((l) => v >= l).length]!;
export const feeling = (w: World, p: Person, o: Person) => word(texts(w.language).feelings, [-59, -24, 15, 45, 75], p.relations[o.id]?.value ?? 0);
/** What somebody is to somebody else, in words. Empty if they are nothing to each other. */
export const kinText = (w: World, p: Person, o: Person) => { const k = kin(w, p, o); return k ? texts(w.language).kin[k][o.gender === 'man' ? 0 : o.gender === 'woman' ? 1 : 2] : ''; };
/** What everybody has to keep to where children live, or nothing in a world of adults. */
export const withKids = (w: World) => minors(w).length > 0;
/** Poison, illness or a wound that is at work right now. */
/** What somebody has, in words they would use themselves. */
const ailments = (w: World, p: Person) => ailsOf(p).map((x) => texts(w.language).ails[x].feels);
const unwell = (w: World, p: Person) => !!p.ill?.some((i) => i.from < w.t && i.until > w.t);
/** What one can see of somebody. The game master also gets to know who sleeps. */
function stateOf(w: World, p: Person, asleep = false): string[] {
  const { state: s } = texts(w.language), out = (p.out ?? 0) > w.t, held = holders(w, p)[0];
  return [...(out ? [s.out] : asleep && p.sleeping ? [s.asleep] : []), ...(p.bound ? [s.bound] : []), ...(p.locked === p.placeId ? [s.locked] : []), ...(p.health < 55 || unwell(w, p) || looksIll(p) ? [s.ill] : []), ...(showing(w, p) ? [s.pregnant] : []), ...(held ? [s.carried(held.name)] : [])];
}
export function bodyText(w: World, p: Person) {
  const n = p.needs, b = texts(w.language).body, steps = [35, 65, 90];
  return [...(w.rules.needs ? [word(b.hunger, steps, n.hunger), word(b.thirst, steps, n.thirst)] : []), word(b.fatigue, steps, n.fatigue), word(b.stress, steps, n.stress), word(b.health, [25, 55, 85], p.health), ...(monthOf(w, p) ? [b.pregnant(monthOf(w, p))] : []), ...(p.sterile ? [b.sterile] : []), ...(unwell(w, p) ? [b.ill] : []), ...ailments(w, p)].join(', ');
}
export const when = (w: World, t: number) => texts(w.language).when(dayOf(w, t), clockOf(w, t));
const things = (w: World, items: Item[], viewer: Person | null) => items.map((i) => `${i.qty}x ${itemName(w, i, viewer)}`).join(', ') || texts(w.language).nothing;
const names = (w: World, ids: string[]) => ids.map((e) => place(w, e)?.name ?? '').filter(Boolean);
/** The ways out of here, as this person sees them: a shut door shows, where its key is does not. */
const exitsOf = (w: World, here: Place, p: Person | null) => here.exits.map((e) => place(w, e)).filter((o) => !!o).map((o) => (o.locked ? `${o.name} (${hasKey(w, p, o) ? texts(w.language).door.yours : texts(w.language).door.shut})` : o.name));

const triedBy = (t: ReturnType<typeof texts>) => t.memory.tried('\0', '').split('\0')[0]!;
/** Same for everybody in a run, so the server can reuse it from its cache. */
export const system = (w: World) => { const t = texts(w.language); return t.person({ moves: allMoves(t, w), premise: w.premise, tone: w.tone, needs: w.rules.needs, death: w.rules.death, kids: withKids(w) }); };
/** How somebody of this age thinks. Empty for everybody who is grown up. */
const stageText = (w: World, p: Person) => (grown(p) ? '' : texts(w.language).family.stages[p.age < 6 ? 0 : p.age < 14 ? 1 : 2]!);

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
  // What somebody has tried more than once in the last hours would otherwise go on for ever.
  const tried = p.memories.filter((m) => w.t - m.t <= 180 && m.text.startsWith(triedBy(t))).map((m) => m.text.slice(triedBy(t).length)), last = tried.pop(), again = last && tried.some((x) => echoes(x, last)) ? last.slice(0, 160) : '';
  const near = others(w, p), known = aware(w, p), seen = (p.seen ??= {}), load = burden(w, p), held = holders(w, p)[0];
  for (const o of near) { seen[o.id] = w.t; (p.met ??= {})[o.id] = p.placeId; }
  // Whom their will is about and who is not here: otherwise they talk of them as if they stood next to them, or look for them where they just were.
  const will = [urgeOf(w, p)?.text, p.goal, p.plan].join(' '), away = w.people.filter((o) => o !== p && o.placeId !== p.placeId && known[o.id] !== true && namedIn(will, [o.name]).length).map((o) => ({ name: o.name, at: lastAt(w, p, o)?.name ?? '' }));
  // Somebody dead whom nobody recognises is simply missing, wherever they lie.
  const gone = (o: Person) => known[o.id] !== true && (o.placeId !== p.placeId || !o.alive);
  return [t.identity({ ...p, who: t.who(p), old: old.map(line), stage: stageText(w, p) }), ...log, t.now({
    views: w.people.filter((o) => o.id !== p.id && (p.relations[o.id] || kin(w, p, o) || (o.placeId === p.placeId && (o.alive || known[o.id] === true)))).map((o) => { const r = p.relations[o.id]; return { name: o.name, role: [o.role, kinText(w, p, o), t.who(o) || (grown(o) ? '' : `${o.age}`)].filter(Boolean).join(', '), feeling: feeling(w, p, o), note: r?.note ?? '', dead: known[o.id] === true && !o.alive, missing: gone(o) && seen[o.id] !== undefined && w.t - seen[o.id]! >= 720 ? t.missing(when(w, seen[o.id]!)) : '' }; }),
    limits: p.limits || t.limits, when: when(w, w.t), place: here.name, description: [here.description, ...here.facts].join(' '), exits: exitsOf(w, here, p), beyond: w.places.filter((o) => o !== here && !here.exits.includes(o.id) && (o.since === undefined || p.memories.some((m) => m.text.includes(o.name)))).map((o) => o.name),
    near: near.map((o) => ({ name: o.name, who: t.who(o), doing: (o.out ?? 0) > w.t ? t.doing.out : o.sleeping ? t.doing.sleeping : o.doing || t.doing.standing, state: stateOf(w, o).filter((s) => s !== t.state.out) })),
    away, dead: visibleDead(w, p.placeId, p).map((x) => `${bodyName(w, x, p)} (${bodyLook(w, x)})`), smell: t.smell[smellAt(w, p.placeId)] ?? '',
    hold: [...(p.bound ? [t.hold.bound] : []), ...(p.locked === p.placeId ? [t.hold.locked] : here.locked ? [hasKey(w, p, here) ? t.hold.roomYours : t.hold.roomShut] : []), ...(load ? [t.hold.carries(load.alive ? load.name : bodyName(w, load, p), liftable(w, load, holders(w, load)))] : []), ...(held ? [t.hold.carried(held.name)] : [])],
    seen: things(w, visibleItems(w, p), p), carried: things(w, itemsOf(w, p.id), p), body: bodyText(w, p), goal: p.goal, plan: p.plan,
    hush: mute ? 'mute' : near.length && !canTalk(w, p) ? 'quiet' : null, possible: menu(legalMoves(w, p, mute)), again, rut: (p.rut ?? 0) > 0, urge: urgeOf(w, p)?.text ?? '', name: p.name,
  })];
}

export const decide = (w: World, p: Person, signal?: AbortSignal, mute = false) =>
  ask<Move>({ system: system(w), user: situation(w, p, mute), schema: legalMoves(w, p, mute), maxTokens: 700, temperature: 0.7, signal, seat: p.id });

/* ---------- consequences in the open world ---------- */

export type Effect =
  | { kind: 'item_new' | 'food_new'; name: string; qty: number; type: ItemKind; /** Who has it in the end, or where it lies. */ at?: string; /** Some small thing that is always there in such a place, pocketed in passing. */ found?: true } | { kind: 'item_gone' | 'broken' | 'takes'; name: string; qty: number; /** Out of the pocket of somebody the act is about. */ pocket?: true } | { kind: 'gives'; name: string; qty: number; to: string } | { kind: 'puts'; name: string; qty: number; hidden: boolean; /** Left out, it is where the act happens. */ place?: string; /** Nobody knows where it lies. */ lost?: boolean }
  | { kind: 'cook'; name: string; how: 'cooked' | 'smoked' | 'dried' } | { kind: 'poison'; name: string; qty: number; deadly: boolean }
  | { kind: 'trap'; what: string; place: string; goes_off: 'after_minutes' | 'someone_enters' | 'item_taken'; minutes: number; item: string } | { kind: 'trap_gone'; what: string }
  | { kind: 'stress'; who: string; points: number }
  | { kind: 'fact_new' | 'fact_gone'; place: string; text: string }
  | { kind: 'path_open' | 'path_closed'; from: string; to: string }
  | { kind: 'door'; place: string; now: 'locked' | 'open' | 'broken' } | { kind: 'key'; opens: string; at: string; hidden: boolean };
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
  /** The place whose locked door gives way without a key, and what is left of the lock. */
  opens_door?: string; door_after?: 'broken' | 'unlocked';
  /** How somebody with the keys leaves the doors here. */
  doors_after?: Record<string, 'locked' | 'open'>;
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
  // What nobody ever does to a child, to their own family or before the eyes of a child is not even on offer.
  const watched = (p: Person) => present(w, p.placeId).some((x) => !grown(x)), open = (p: Person) => grown(p) && !watched(p) && (!actor || p === actor || mayLove(w, actor, p));
  const groups = [others.filter(open), others.filter((p) => grown(p) && !open(p)), others.filter((p) => !grown(p))], spared = (p: Person, l: readonly string[]) => l.filter((h) => (h !== 'assaulted' || open(p)) && (h !== 'tortured' || grown(p)));
  // Somebody who wants to hurt nobody may push or slip, but does not kill in passing. And nobody dies of looking through a shelf: of their own act only those die who want to, or whom it goes wrong for.
  return list({ anyOf: [...groups.filter((g) => g.length).map((g) => fate(g, spared(g[0]!, o.gentle ? GENTLE : harms))), ...(actor && who.includes(actor) ? [fate([actor], spared(actor, o.deadly ? harms : harms.filter((h) => h !== 'killed' && h !== 'dying')))] : [])] }, Math.min(who.length, 12)) as Schema;
}

const MEAL = new Set<ItemKind>(['food', 'drink']);
/** `by` sees things under the names they know, and an event under their plain ones. */
export function effects(w: World, items: Item[], by: Person | null, big: boolean, what = '', /** Where it goes wrong, a key may slip out of a pocket. Otherwise only an act about the key moves it. */ fails = false, /** Where they get to in the time they have. */ reach: string[] = []): Schema {
  const people = { enum: living(w).map((p) => p.name) }, places = { enum: w.places.map((p) => p.name) }, label = (i: Item) => itemName(w, i, by), set = (l: Item[]) => ({ enum: [...new Set(l.map(label))] });
  const facts = w.places.flatMap((p) => p.facts);
  // Food is an effect of its own, or in a hungry world every rope and every crate becomes something to eat.
  // What is made for somebody is theirs in the end.
  const mates = by ? present(w, by.placeId).filter((o) => o !== by).map((o) => o.name) : [];
  const fresh = (kind: string, type: ItemKind[]) => obj({ kind: { const: kind }, name: text(40, 2), qty: int(1, big ? 30 : 3), type: { enum: type }, ...(by && { at: { enum: [by.name, ...mates, place(w, by.placeId)!.name] } }) });
  const kinds: Schema[] = [fresh('item_new', ITEM_KINDS.filter((k) => !MEAL.has(k))), fresh('food_new', [...MEAL]), obj({ kind: { const: 'fact_new' }, place: places, text: text(110, 5) })];
  if (living(w).length) kinds.push(obj({ kind: { const: 'stress' }, who: people, points: int(-40, 40) }));
  if (by) {
    const own = items.filter((i) => i.ownerId === by.id), near = present(w, by.placeId).filter((o) => o !== by);
    // What lies about can be put away or handed on as well, without taking it first. Nobody parts with a key in an act that is not about it.
    const loose = about(what, items.filter((i) => (i.ownerId === by.id || i.placeId) && (!i.opens || !what || isKey(what) || ALL.test(what))), label);
    if (loose.length) kinds.push(obj({ kind: { const: 'puts' }, name: set(loose), qty: int(1, 20), ...(reach.length && { place: { enum: [place(w, by.placeId)!.name, ...reach] } }), hidden: { type: 'boolean' } }));
    if (loose.length && near.length) kinds.push(obj({ kind: { const: 'gives' }, name: set(loose), qty: int(1, 20), to: { enum: near.map((o) => o.name) } }));
  }
  // Tools and weapons outlast their use. They only go if they break, and the word for it says so. What somebody only fetches is not used up, or the model notes down six bottles as gone, again and again.
  const lasting = items.filter((i) => i.kind === 'tool' || i.kind === 'weapon'), free = items.filter((i) => big || (!lasting.includes(i) && (!i.opens || fails || isKey(what)))), only = !!by && GETS.test(what) && !MAKES.test(what), spent = by ? about(what, only ? free.filter((i) => (i.ownerId === by.id && speaks(what, label(i))) || (fails && i.opens)) : free, label) : free;
  if (spent.length) kinds.push(obj({ kind: { const: 'item_gone' }, name: set(spent), qty: int(1, 30) }));
  if (lasting.length && !big) kinds.push(obj({ kind: { const: 'broken' }, name: set(lasting), qty: { const: 1 } }));
  if (facts.length) kinds.push(obj({ kind: { const: 'fact_gone' }, place: places, text: { enum: [...new Set(facts)] } }));
  if (w.places.length > 1) kinds.push(obj({ kind: { const: 'path_open' }, from: places, to: places }), obj({ kind: { const: 'path_closed' }, from: places, to: places }));
  if (big) kinds.push(obj({ kind: { const: 'door' }, place: places, now: { enum: ['locked', 'open', 'broken'] } }), obj({ kind: { const: 'key' }, opens: places, at: { enum: [...living(w).map((p) => p.name), ...w.places.map((p) => p.name)] }, hidden: { type: 'boolean' } }));
  if (by) {
    const meals = items.filter((i) => i.kind === 'food' || i.kind === 'drink'), raw = items.filter((i) => i.part === 'flesh' && (i.state ?? 'raw') === 'raw'), here = place(w, by.placeId)!, traps = (w.traps ?? []).filter((x) => x.placeId === here.id);
    if (meals.length) kinds.push(obj({ kind: { const: 'poison' }, name: set(meals), qty: int(1, 30), deadly: { type: 'boolean' } }));
    if (raw.length) kinds.push(obj({ kind: { const: 'cook' }, name: set(raw), how: { enum: ['cooked', 'smoked', 'dried'] } }));
    if (traps.length) kinds.push(obj({ kind: { const: 'trap_gone' }, what: { enum: traps.map((x) => x.what) } }));
  }
  return list({ anyOf: kinds }, big || ALL.test(what) ? 8 : 5) as Schema;
}

/** What somebody leaves ready to go off later. It is a decision of its own: among the effects a running fuse was often only noted down as a trace, and never went off. */
function left(w: World, items: Item[], by: Person): Schema {
  const here = place(w, by.placeId)!;
  const rest = { what: text(180, 10), place: { enum: [here.name, ...ways(w, here, by).map((o) => o.name)] }, item: { enum: ['-', ...new Set(items.map((i) => itemName(w, i, by)))] } };
  // Only a clock has minutes. With one form for all, a tripwire was given a time as well and went off by itself.
  return { anyOf: [obj({ goes_off: { enum: ['never', ...(w.traps?.some((x) => x.placeId === here.id) ? ['as_before'] : [])] } }), obj({ goes_off: { enum: ['someone_enters', 'item_taken'] }, ...rest }), obj({ goes_off: { const: 'after_minutes' }, minutes: int(1, 2880), ...rest })] };
}

/** What lies openly in the places next to this person: near enough to fetch it on the way. */
const nextDoor = (w: World, p: Person) => {
  const next = p.bound || lockedIn(p) ? [] : ways(w, place(w, p.placeId)!, p).map((o) => o.id);
  return w.items.filter((i) => i.qty > 0 && !i.hiddenBy && !!i.placeId && next.includes(i.placeId)).slice(0, 14);
};

/** "water bottle" and "water bottles (6)" are the same thing. */
const alike = (a: string, b: string) => { const x = a.toLowerCase(), y = b.toLowerCase(), n = Math.max(5, Math.min(x.length, y.length) - 2); return x.slice(0, n) === y.slice(0, n) || x.includes(y) || y.includes(x); };
/** Parts of a body only come from a body, never out of thin air. */
const REMAINS = /fleisch|knochen|schädel|haut(?!creme)|skalp|gewebe|(?<!\p{L})haare?(?!\p{L})|zähne|(?<!\p{L})(?:meat|flesh|bones?|skull|hair|teeth|skin|scalp|tissue)(?!\p{L})/iu, FLESH = /fleisch|gewebe|hautst|(?:stück|streifen|fetzen|brocken)\s+(?:\p{L}+\s+)?(?:haut|fett|muskel)|(?<!\p{L})(?:meat|flesh|tissue|(?:piece|strip|shred|chunk|scrap)s?\s+of\s+(?:\p{L}+\s+)?(?:skin|fat|muscle))(?!\p{L})/iu;
const LIMBS = /schenkel|waden|rippen?(?!\p{L})|leber|niere|zunge|hirn|gedärm|innerei|mensch|leiche|(?<!\p{L})(?:thighs?|calf|ribs?|liver|kidneys?|tongue|brains?|guts|human|corpse)(?!\p{L})/iu;
const CORPSE = /leiche|leichnam|eingeweide|gedärm|gewebe|(?<!\p{L})(?:corpse|dead body|entrails|guts|tissue)(?!\p{L})/iu;
/** Whether a meal by this name can only be somebody who lies dead here. */
const ofBody = (w: World, placeId: string, name: string) => { const dead = deadAt(w, placeId); return dead.length > 0 && (REMAINS.test(name) || LIMBS.test(name) || dead.some((x) => name.toLowerCase().includes(x.name.split(' ')[0]!.toLowerCase()))); };
/** "The shackle springs off", "the lock hangs there, bent". */
const LOCK = /schloss|bügel|riegel|(?<!\p{L})(?:locks?|shackle|bolt)(?!\p{L})/iu, BURST = /br[iea]ch|broch|entzwei|zerspr|zertrümm|gehebelt|spring|sprang|verbogen|break|broke|smash|snap|shatter|burst|bent|gives? way/iu;
/** "She locks the door behind her", "he slides the bolt". */
const SHUTS = /(?:schließt?|sperrt?)\s[^.,;]*(?<!\p{L})(?:ab|zu)(?!\p{L})|abgeschlossen|abzuschließen|verriegel|riegel|(?<!\p{L})(?:locks?|locked|bolts?|bolted)(?!\p{L})/iu;
/** Cutting a body open is done with a blade and said so. Whoever turns it over and looks at its wounds does not open it. */
const CUTS = /schneid|(?<=ge)schnitten|schlitz|säg|sezier|obduz|obduktion|zerleg|zerteil|zerstück|ausweid|ausnehm|(?<!\p{L})(?:er)?öffne?\p{L}* .*(?:leib|leiche|bauch|brust|körper|schädel)|(?<!(?:a|an|the|of|deep|small|long|two|three|some|with) )(?<!\p{L})cut(?:s|ting)? (?!on |wound|mark)|(?<!\p{L})(?:slic|slit|saw(?!\s+(?:him|her|that|the))|sawing|dissect|autops|carv|gut(?:s|ting)? |butcher|dismember|opens? .*(?:body|belly|chest|corpse|skull))/iu;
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
  // First what somebody takes, then what they use up or make of it, and last what leaves their hands again. In any other order a thing goes twice or comes back.
  const turn = (e: Effect) => (e.kind === 'takes' ? 0 : e.kind === 'gives' ? 2 : e.kind === 'puts' ? 3 : 1), steps = effects.map((e, i) => ({ e, i })).sort((a, b) => turn(a.e) - turn(b.e) || a.i - b.i).map((x) => x.e);
  const stock = (n: string) => (by ? itemsOf(w, by.id).filter((i) => label(i) === n).reduce((sum, i) => sum + i.qty, 0) : 0), due = (n: string) => effects.reduce((sum, e) => sum + ((e.kind === 'gives' || e.kind === 'puts') && e.name === n ? e.qty : e.kind === 'trap' && e.item === n ? 1 : 0), 0);
  /** Moves things pile by pile: out of their own pocket, and only if there is nothing in it from where it lies. */
  const move = (n: string, qty: number, to: Parameters<typeof transfer>[3]) => { let left = qty; for (let i = own(n); i && left > 0; i = own(n)) left -= transfer(w, i, left, to); const i = left === qty ? lies(n) ?? (by ? nextDoor(w, by).find((x) => label(x) === n) : undefined) ?? (effects.some((e) => e.kind === 'gives' && e.name === n && to.ownerId === undefined) ? undefined : pocket(n)) : undefined; if (i) transfer(w, i, left, to); };
  /** Out of somebody's pocket only if it is about them, or if there is none to be had without that. */
  const fetched = (n: string, theirs?: boolean) => (theirs ? pocket(n) : undefined) ?? lies(n) ?? (by ? nextDoor(w, by).find((x) => label(x) === n) : undefined) ?? pocket(n);
  if (by) for (const e of steps) if (e.kind === 'takes') { let left = e.qty; for (let i = fetched(e.name, e.pocket); i && left > 0; i = fetched(e.name, e.pocket)) left -= transfer(w, i, left, { ownerId: by.id }); }
  // What changes hands or goes into a trap is not used up as well: only what is left of it can be.
  let eaten = 0;
  for (const e of steps) if (e.kind === 'item_gone' || e.kind === 'broken') { const out = due(e.name), qty = out || (!by && effects.some((x) => 'name' in x && x.name === e.name && x.kind === 'takes')) ? Math.min(e.qty, stock(e.name) - out) : e.qty; if (qty > 0) { const i = near(e.name); if (i && MEAL.has(i.kind)) eaten += Math.min(qty, i.qty); use({ name: e.name, qty }); } }
  for (const e of steps) switch (e.kind) {
    case 'item_gone': case 'broken': case 'takes': break;
    case 'gives': { const o = by && present(w, placeId).find((x) => x.name === e.to); if (o) move(e.name, e.qty, { ownerId: o.id }); break; }
    case 'puts': if (by) move(e.name, e.qty, { placeId: (e.place && at(e.place)?.id) || placeId, ...(e.hidden && { hiddenBy: e.lost ? 'world' : by.id }) }); break;
    case 'item_new': case 'food_new': { // A person cannot conjure more of what already exists; only an event may bring supplies.
      const meal = e.type === 'food' || e.type === 'drink', twin = by && e.found ? w.items.find((x) => x.placeId === placeId && !x.hiddenBy && alike(x.name, e.name)) : undefined;
      if (twin) { transfer(w, twin, 1, { ownerId: by!.id }); break; }
      if (by && !e.found && ((!(meal && (mixed.from || eaten)) && w.items.some((x) => alike(x.name, e.name))) || (!mixed.from && ((REMAINS.test(e.name) && (deadAt(w, placeId).length || present(w, placeId).some((o) => o.health < 50))) || (meal && ofBody(w, placeId, e.name)))))) break;
      // Nobody files a key that opens nothing. An event may bring one, and then it fits.
      if (by && isKey(e.name) && w.places.some((o) => o.locked !== undefined)) break;
      const opens = by ? undefined : opensBy(w, e.name);
      const qty = meal && mixed.from ? Math.min(e.qty, flesh) : meal && eaten && w.items.some((x) => alike(x.name, e.name)) ? Math.min(e.qty, eaten) : e.qty; if (!qty) break;
      if (meal && mixed.from) flesh -= qty;
      w.items.push({ id: newId(w, 'i'), name: meal && mixed.from && (LIMBS.test(e.name) || w.people.some((x) => !x.alive && e.name.toLowerCase().includes(x.name.split(' ')[0]!.toLowerCase()))) ? t.items.flesh.cooked : whole(e.name), kind: e.type, qty, ...(!by || (e.at && at(e.at)?.id === placeId) ? { placeId, ownerId: null } : { placeId: null, ownerId: present(w, placeId).find((x) => x.name === e.at)?.id ?? by.id }), hiddenBy: null, ...(opens && { opens }), ...(meal ? mixed : {}), ...(e.type === 'drink' && !mixed.taint && foul(w, placeId) && { taint: { harm: 30, by: null, knows: [] } }) });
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
    case 'path_open': case 'path_closed': {
      const a = at(e.from), b = at(e.to); if (!a || !b) break;
      // A hole in the wall is a way in, however well the door is locked. Calling the locked door itself a way opens nothing.
      if (e.kind === 'path_open' && (!by || !a.exits.includes(b.id))) for (const o of [a, b]) if (o.locked) setDoor(w, o, 'open');
      (e.kind === 'path_open' ? connect : disconnect)(w, a.id, b.id); break;
    }
    case 'door': { const o = at(e.place); if (o) setDoor(w, o, e.now); break; }
    case 'key': { const o = at(e.opens), p = living(w).find((x) => x.name === e.at), lies = at(e.at); if (o && (p || lies)) putKey(w, o, p ? { person: p.id } : { place: lies!.id, hidden: e.hidden }); break; }
  }
  return out;
}

/** The most places a world has. */
export const MOST_PLACES = 16;
export type Site = { name: string; description: string; indoor: boolean; ground: Place['ground']; size?: number | undefined; props?: string[] };
const OUTDOORS = new Set<string>(['grass', 'sand', 'earth', 'water', 'snow']);
/** Rooms with a floor of earth. */
const UNDERGROUND = /keller|höhle|stollen|schacht|tunnel|bunker|cellar|cave|dugout/i;
/** The model likes to call a beach a room. What the text shows has to be in the picture, and a wardrobe does not belong on a beach. */
function plausible<T extends Site>(o: T, setting?: Setting, set?: Partial<Site>): T & { props: string[] } {
  let { indoor, ground } = o;
  if (set?.indoor !== undefined || UNDERGROUND.test(o.name)) { /* It stays what it is. */ } else if (building(o.name)) { indoor = true; if (OUTDOORS.has(ground) && !set?.ground) ground = 'wood'; } else if (OUTDOORS.has(ground)) indoor = false;
  return { ...o, indoor, ground, props: furnish(sensible(o.props ?? [], o.name, indoor), o.description, indoor).filter((x) => (indoor || !HOUSEHOLD.has(x)) && (x !== 'palm' || setting === 'sea' || setting === 'desert')) };
}
/** Adds a place to a living world. It finds a free spot next to the places it is connected to, and no other place moves. `there`: whether it lies on the side that was asked for. */
export function addPlace(w: World, s: Site, next: Place[], side?: Side, set?: Partial<Site>): { place: Place; there: boolean } {
  const known = [...w.places], { name, description, indoor, ground, props } = plausible({ ...s, ...set }, w.setting, set), size = set?.size ?? s.size;
  let free = name; for (let n = 2; known.some((o) => o.name.toLowerCase() === free.toLowerCase()); n++) free = `${name} ${n}`;
  const o: Place = { id: newId(w, 'o'), name: free, description, indoor, ground, x: 0, y: 0, w: 5, h: 4, props, exits: [], facts: [], talk: 0, quietUntil: 0, since: w.t };
  w.places.push(o); for (const x of next) connect(w, x.id, o.id);
  fit(o, w.places, size); return { place: o, there: settle(o, known, side) };
}

/** How many rooms somebody gets through in the course of an act. */
const stepsIn = (minutes: number) => 1 + Math.min(3, Math.floor(minutes / 5));
/** Every place one can walk to from here, the nearest first. Locked doors are in the way, unless this person has the key or they are `forced`. */
export function within(w: World, from: Place, steps = Infinity, p: Person | null = null, forced: Place[] = []): Place[] {
  const out = [from]; let edge = [from];
  for (let i = 0; i < steps && edge.length; i++) { edge = [...new Set(edge.flatMap((o) => ways(w, o, p, forced)))].filter((o) => !out.includes(o)); out.push(...edge); }
  return out.slice(1);
}

type Found = Pick<Site, 'name' | 'description' | 'indoor' | 'ground'>;
/** Where a free action left somebody. A place nobody knew is added, and everybody else can follow. Whoever they carry comes along. `behind`: doors they have just locked, which stay locked behind them. */
export function arrive(w: World, p: Person, name: string, found?: Found, behind: Place[] = []): WorldEvent[] {
  const t = texts(w.language), here = place(w, p.placeId) as Place;
  // Whoever is held back gets nowhere, whatever they set out to do.
  if (p.bound || lockedIn(p)) return [];
  const shut = !!here.locked && !hasKey(w, p, here);
  const to = w.places.find((o) => o.name === (found?.name ?? name)) ?? (found && !shut && w.places.length < MOST_PLACES ? addPlace(w, found, [here]).place : undefined);
  if (!p.alive || !to || to === here || shut) return [];
  // A locked door on the way stays shut, whatever the text says. Only where there is no way at all does a new one open.
  if (!within(w, here, Infinity, p).includes(to)) { if (within(w, here, Infinity, p, w.places).includes(to)) return []; connect(w, here.id, to.id); }
  for (const o of [here, to]) if (o.locked && !behind.includes(o)) setDoor(w, o, 'open');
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
  // "Bücher" are books as well as "Buch".
  const words = (x: string) => x.toLowerCase().replace(/[äöü]/g, (c) => ({ ä: 'a', ö: 'o', ü: 'u' })[c]!).split(/[^\p{L}]+/u).filter((y) => y.length > 2), said = words(story);
  return words(name).some((x) => said.some((y) => y.startsWith(x.slice(0, Math.max(4, x.length - 2))) || (y.length > 3 && (x.startsWith(y) || x.endsWith(y)))));
}
/** The things an act is about, if it names them. A list with everything on it tempts the model to take whatever stands first. */
function about(what: string, l: Item[], name: (i: Item) => string): Item[] { const said = ALL.test(what) ? [] : l.filter((i) => speaks(what, name(i))); return said.length ? said : l; }
/** Acts that are after something, acts that leave something behind, and acts that go for a lock. */
const GETS = /(?<!\p{L})(?:mit|weg|ab|ein|auf|heraus|raus|zusammen)?(?:ge)?(?:nehm|nimm|nahm|hol|steck|such|durchsuch|durchwühl|pack|klau|stehl|stiehl|entwend|überfall|greif|schnapp|besorg|sammel|sammle|hebe?(?!l)|take|grab|fetch|pocket|search|look for|steal|rob|snatch|seize|get|gather|collect|pick up|find)/iu;
/** "Set to thirty minutes", "in half an hour": a fuse runs as long as the words say. */
const NUMBERS: Record<string, number> = { ein: 1, eine: 1, einen: 1, eines: 1, einer: 1, einem: 1, one: 1, a: 1, an: 1, zwei: 2, two: 2, drei: 3, three: 3, vier: 4, four: 4, fünf: 5, five: 5, sechs: 6, six: 6, sieben: 7, seven: 7, acht: 8, eight: 8, neun: 9, nine: 9, zehn: 10, ten: 10, zwölf: 12, twelve: 12, fünfzehn: 15, fifteen: 15, zwanzig: 20, twenty: 20, fünfundzwanzig: 25, 'twenty-five': 25, dreißig: 30, thirty: 30, vierzig: 40, forty: 40, fünfundvierzig: 45, 'forty-five': 45, fünfzig: 50, fifty: 50, sechzig: 60, sixty: 60, neunzig: 90, ninety: 90 };
export function minutesIn(s: string): number | undefined {
  if (/halben? stunde|half an hour/iu.test(s)) return 30; if (/dreiviertelstunde|three quarters of an hour/iu.test(s)) return 45; if (/viertelstunde|quarter of an hour/iu.test(s)) return 15;
  const m = /(\d+|[\p{L}-]+)[ -](minuten?|minutes?|stunden?|hours?)(?!\p{L})/iu.exec(s), n = m && (/\d/.test(m[1]!) ? Number(m[1]) : NUMBERS[m[1]!.toLowerCase()]);
  return n ? clamp(/^[sh]/iu.test(m[2]!) ? n * 60 : n, 1, 2880) : undefined;
}
/** How many of a thing an act speaks of at most: "three of the six bottles". Without a number it stays open. */
export function numberOf(what: string, name: string): number | undefined {
  const words = what.toLowerCase().split(/[^\p{L}\d-]+/u).filter(Boolean); let most: number | undefined;
  // "... and pocket a third one": then the number before it is not all of it.
  if (/(?<!\p{L})(?:noch|weiter\p{L}*|zusätzlich\p{L}*|(?:zweit|dritt|viert|fünft|sechst)e[nrs]?|another|more|extra|second|third|fourth|fifth)(?!\p{L})/iu.test(what)) return undefined;
  words.forEach((x, i) => { const n = /^\d+$/.test(x) ? Number(x) : NUMBERS[x], next = words.slice(i + 1, i + 4), at = next.findIndex((y) => speaks(y, name)); if (n && at >= 0 && !next.slice(0, at).some((y) => /^(?:paar|dutzend|few|couple|dozen)/u.test(y))) most = Math.max(most ?? 0, n); });
  return most;
}
/** Whoever only waits, with a charge in their hand or not, has set nothing up. "I hide behind the door" is no thing put away. */
const LURKS = /(?<!\p{L})(?:ab|er)?(?:wart|lauer)|(?<!\p{L})(?:wait|lurk|ambush)/iu, SETS = /spann|bau|befestig|bind|install|verkabel|verdraht|zünder|präparier|(?<!\p{L})(?:set|rig|wire|attach|arm|plant|fuse|timer)(?!\p{L})/iu, MYSELF = /\p{L}*(?:versteck|stell|leg|setz|hide|place|lay|put)\p{L}* (?:mich|sich|myself|himself|herself)/giu;
/** Whoever makes something uses up what it is made of, and whoever eats uses up the meal. */
const MAKES = /(?<!\p{L})(?:\p{L}{0,5}(?:bau|bastel|mach|koch|brat|back|näh|knüpf|bind|fessel|brenn|zünd|heiz|füll|misch|rühr|schütt|gieß|benutz|verwend|reparier|flick|versorg|behandel)|iss|esse|trink|schluck|vergift|eat|drink|swallow|make|build|cook|bake|sew|tie|burn|light|mix|pour|stir|poison|use|using|repair|fix|mend|treat|bandage)/iu;
/** "I lay all my food on the table": everything of the kind goes, also what nobody lists. */
const allOfIt = (what: string) => PUTS.test(what) && ALL.test(what) && /(?<!\p{L})(?:alles?|allen|ganze[ns]?|sämtlich\p{L}*|all|whole|every\p{L}*)(?!\p{L})/iu.test(what);
/** "I drink it", "she eats", and not "something to eat". */
const INGESTS = /(?<!\p{L})(?:(?:auf)?(?:esse|isst|iss)|(?:aus)?trink(?:e|t)|schluck(?:e|t)|(?<!to )(?:eat|drink|swallow)s?)(?!\p{L})/iu, GIVES = /(?<!\p{L})(?:über|ab|weiter|zurück)?(?:geb|gib|reich|schenk|drück|give|hand|pass)/iu;
const HIDES = /versteck|verberg|verbirg|(?<!\p{L})(?:hid(?:e|es|ing)|stash)/iu, TRAPS = /falle|schling|grube|(?<!\p{L})mine|bombe|spreng|granate|stolper|gift|trap|snare|bomb|explosive|grenade|trip|poison/iu;
/** How things come out of a pocket, and how they get lost. */
const PULLS = /(?<!\p{L})(?:\p{L}{0,7}zieh|\p{L}{0,7}zog|pull|slip\p{L}* .* out)/iu, LOSES = /verlier|verlor|(?<!\p{L})(?:ent)?(?:fällt|fiel|gleitet|rutscht)|(?<!\p{L})(?:lose|lost|drop|fall|fell)/iu;
const PUTS = /(?<!\p{L})(?:hin|ab|weg|zurück)?(?:ge)?(?:leg|versteck|stell|schieb|deponier|werf|wirf|lass|häng|bring|räum|vergrab|füll|put|hide|lay|place|drop|leave|throw|hang|stash|bury|fill)/iu, OPENS = /schlüssel|schloss|(?:auf|ab)(?:zu)?schließ|schließ\p{L}*\s[^.,;]*(?<!\p{L})ab(?!\p{L})|schließ\p{L}*\s.*(?<!\p{L})auf(?!\p{L})|aufbrech|brech\p{L}*\s.*(?<!\p{L})auf(?!\p{L})|knack|unlock|(?<!\p{L})(?:locks?|keys?|break|pry|force)(?!\p{L})/iu;
/** Words for more than one thing. And what nobody just finds in a drawer. */
const ALL = /(?<!\p{L})alles(?!\p{L})|etwas|vorr[aä]t|essen|essbar|proviant|lebensmittel|nahrung|getränk|sachen|(?<!\p{L})zeug(?!\p{L})|beute|habseligkeit|nützlich|brauchbar|wertvoll|plünder|raub|everything|(?:some|any)thing|food|supplies|useful|valuable|plunder|(?<!\p{L})(?:drinks?|things|stuff|loot|rob|belongings)(?!\p{L})/iu,
  EATS = /(?<!\p{L})(?:iss|ess|trink|hunger|hungrig|durst|wasser|bier|wein(?!en)|schnaps|alkohol|flasche|dose|brot|suppe|kaffee|tee(?!\p{L})|eat|drink|hungry|thirst|water|beer|wine|liquor|bottle|can(?!\p{L})|tin|bread|soup|coffee|tea(?!\p{L}))/iu, DEAR = /pistole|gewehr|revolver|flinte|munition|spreng|bombe|granate|(?<!\p{L})(?:gift|gun|rifle|ammo|cash)|geld|pistol|ammunition|explosive|bomb|grenade|poison|money/iu;
const BREAKS = /br[ieä]ch|broch|kaputt|zerspr|splitter|reiß|riss|knick|verb[io]e?g|stumpf|zerstör|schm[ie]lz|verbrenn|break|broke|snap|shatter|crack|tear|torn|bend|bent|blunt|destroy|melt|burn/iu;
/** What only comes of an act that works. */
const GAINS = ['item_new', 'food_new', 'takes', 'poison', 'trap', 'trap_gone', 'cook', 'path_open', 'path_closed', 'fact_new', 'fact_gone'];
/** What a verdict changes about things and places, without what does not follow from the act. */
function sound(w: World, a: Act, v: Verdict): Effect[] {
  const failed = v.outcome?.endsWith('fails'), blast = !!v.force && v.force !== 'none', story = `${a.what} ${v.result}`, assault = v.people?.some((f) => f.body === 'assaulted');
  // A key that slips out of a pocket is lost and not gone. It lies here until somebody finds it.
  const isLost = (e: Effect) => e.kind === 'item_gone' && !blast && !BREAKS.test(v.result) && w.items.some((i) => i.opens && i.name === e.name);
  // Somebody else only loses it if the text says so. "The key stays where it is" is the usual end of a theft that fails.
  const stays = (e: Effect) => isLost(e) && !LOSES.test(v.result) && w.items.some((i) => i.opens && 'name' in e && i.name === e.name && i.ownerId && i.ownerId !== a.by);
  // Whoever pulls a key out of somebody's pocket has it, and whoever fetches a lamp has not used it up.
  const gets = (name: string) => sentences(v.result).some((s) => speaks(s, name) && (GETS.test(s) || PULLS.test(s)) && !LOSES.test(s) && !BREAKS.test(s)), seized = new Set<Effect>();
  const after = !failed && isKey(a.what) && (GETS.test(a.what) || PULLS.test(a.what));
  const seize = (e: Effect): Effect | null => { if (e.kind !== 'item_gone' || blast || !(after || gets(e.name))) return null; const i = w.items.find((x) => x.opens && x.name === e.name && x.ownerId && x.ownerId !== a.by); if (!i) return null; const got: Effect = { kind: 'takes', name: e.name, qty: 1 }; seized.add(got); return got; };
  const keeps = (e: Effect) => e.kind === 'item_gone' && gets(e.name) && !PUTS.test(v.result.replace(/Verstecke?s?(?!\p{L})/gu, '')) && w.items.some((i) => i.kind === 'other' && !i.opens && i.name === e.name) && !v.people?.some((f) => f.state === 'bound') && !v.effects.some((x) => x.kind === 'item_new' || x.kind === 'food_new');
  return v.effects.map((e): Effect => seize(e) ?? (e.kind === 'item_gone' && isLost(e) && !stays(e) ? { kind: 'puts', name: e.name, qty: 1, hidden: true, lost: true } : e)).filter((e) => {
    // Where it fails, nothing new comes of it. Where it comes to sexual violence, no trace is described.
    if (seized.has(e)) return true;
    if (keeps(e) || stays(e) || (failed && !blast && GAINS.includes(e.kind))) return false;
    if (assault && e.kind === 'fact_new') return false;
    // The model sometimes empties all pockets on the way: things only go where somebody speaks of them.
    if (e.kind === 'puts' || e.kind === 'gives') return speaks(story, e.name) || (e.kind === 'puts' && allOfIt(a.what));
    // "She packs all the food" names nothing, and for what comes out of a pocket there are many words.
    if (e.kind === 'takes') return speaks(story, e.name) || ALL.test(story) || w.items.some((i) => i.ownerId && i.ownerId !== a.by && i.name === e.name);
    if (e.kind === 'item_new' && e.found) return !DEAR.test(e.name);
    // A knife is not used up by what somebody makes with it. It has to break in the text as well.
    if (e.kind === 'broken') return speaks(story, e.name) && (blast || BREAKS.test(v.result));
    return e.kind !== 'item_gone' || speaks(story, e.name) || v.effects.some((x) => (x.kind === 'item_new' && !x.found) || x.kind === 'food_new');
  });
}
/** What only happens later is not told in advance: "Without help he dies within two hours". */
const AHEAD = /(?<!\p{L})(?:ohne Hilfe|(?:in|innerhalb) (?:\p{L}+ ){0,3}(?:Stunden?|Minuten|Tagen?)|without help|(?:in|within) (?:\p{L}+ ){0,3}(?:hours?|minutes?|days?))(?!\p{L})/iu, FADES = /(?<!\p{L})(?:stirbt|sterben|verblut\p{L}*|tot|bewusstlos|dies?|dead|unconscious|bleeds?)(?!\p{L})/iu;
function onlyNow(story: string): string { const all = sentences(story), kept = all.filter((s) => !(AHEAD.test(s) && FADES.test(s))); return (kept.length ? kept : all).join(' '); }
/** "Nobody is in the room" is left out where somebody is. */
const EMPTY = /(?<!\p{L})(?:niemand|keiner|nobody|no one|no-one) (?:(?:ist|war|befindet sich|hält sich|is|was) (?:\p{L}+ )?(?:im|in|hier|da|dort|drin|inside|here|there)|(?:is|was) in)(?!\p{L})/iu;
function peopled(story: string, others: boolean): string { const all = sentences(story), kept = others ? all.filter((s) => !EMPTY.test(s)) : all; return (kept.length ? kept : all).join(' '); }
/** Leaves out what others do meanwhile: "Piet stands by and watches", "After a while Piet comes in". They decide that themselves. */
function onlyTheAct(w: World, story: string, by: Person | null, touched: Set<Person>, things: string[] = []): string {
  const all = sentences(story), kept = all.filter((s) => { const first = living(w).map((o) => ({ o, at: s.search(named(o.name)) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at)[0]; return !first || first.o === by || touched.has(first.o) || things.some((n) => speaks(s, n)) || (first.at > 0 && (/(?<!\p{L})(?:er|sie|he|she)(?!\p{L})/iu.test(s.slice(0, first.at)) || (!!by && named(by.name).test(s)))); });
  return (kept.length ? kept : all).join(' ');
}

/* ---------- acts ---------- */

/** What the game master has to know of somebody to decide what an act does to them. */
function sketch(w: World, p: Person) {
  const { state } = texts(w.language), own = itemsOf(w, p.id), weapon = own.find((i) => i.kind === 'weapon'), rest = own.filter((i) => i !== weapon);
  return [p.role, texts(w.language).who(p) || `${p.age}`, bodyText(w, p), ...stateOf(w, p, true), ...(weapon ? [state.armed(weapon.name)] : []), ...(rest.length ? [state.has(rest.slice(0, 6).map((i) => i.name).join(' + '))] : [])].join(', ');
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
  // Doors that are locked for this person. Something that goes off has no key. A key that lies here in sight is as good as one in the pocket.
  const inSight = p ? handy(w, p) : [], ready = inSight.filter((o) => o.locked);
  const locks = [here, ...here.exits.map((e) => place(w, e)!)].filter((o) => o?.locked && !hasKey(w, p, o) && !inSight.includes(o)), steps = stepsIn(a.minutes);
  // Whoever has a key can lock and unlock in passing. It is settled before the text, or the text locks a door that stays open.
  const keyed = p ? [...new Set([...doorsOf(w, p, within(w, here, steps, p)), ...inSight])] : [], rooms = p && !p.bound && !lockedIn(p) ? [here, ...beside.map((o) => place(w, o.placeId)!)].filter((o, i, l) => l.indexOf(o) === i && present(w, o.id).some((x) => x !== p)) : [];
  const reachable = (forced: Place[]) => (p ? within(w, here, steps, p, [...ready, ...forced]).map((o) => o.name) : []), far = reachable([]), roll = luck < 30 ? 'fails' : luck < 60 ? 'partly' : 'works';
  // First everything that happens, then the text: it can only tell what has been decided. The die binds the model: for
  // anything risky there is no other outcome on offer.
  const BLAST = { enum: ['fire', 'explosion'] }, risky = `risky_${roll}`, lost = roll === 'fails';
  // Where it fails, nothing new is on offer either, or the text tells of a success the world knows nothing about.
  const change = (fails: boolean) => effects(w, [...items, ...pockets, ...fetch], p, false, a.what, fails, far) as { items: { anyOf: { properties: { kind: { const: string } } }[] } }, changes = change(false), losses = change(true);
  // What somebody has afterwards and did not have before is a question of its own, for each thing once. In a list the model repeats itself or takes whatever stands first.
  // Only an act that is after something gets the question, or whoever ties somebody up takes their money as well.
  const around = p ? [...items.filter((i) => i.ownerId !== p.id), ...pockets, ...fetch] : [], title = (i: Item) => itemName(w, i, p), after = GETS.test(a.what) || ALL.test(a.what);
  const wanted = after ? about(a.what, ALL.test(a.what) || EATS.test(a.what) ? around : around.filter((i) => !MEAL.has(i.kind) || speaks(a.what, title(i))), title) : around.filter((i) => speaks(a.what, title(i)));
  // How much of each thing they have on them in the end, next to what they have now. Where it came from and what is left there follows from that, so nothing is counted twice.
  const count = (l: Item[]) => l.reduce((m, i) => m.set(title(i), (m.get(title(i)) ?? 0) + i.qty), new Map<string, number>()), lies = count(wanted), has = count(p ? itemsOf(w, p.id) : []);
  const ledger = [...new Set([...lies.keys(), ...(p ? itemsOf(w, p.id) : []).filter((i) => !i.opens && (speaks(a.what, title(i)) || allOfIt(a.what))).map(title)])].slice(0, 16).map((n) => ({ n, key: `${n} (${t.gm.before(has.get(n) ?? 0)})`, had: has.get(n) ?? 0, there: lies.get(n) ?? 0 }));
  const shape = (force: unknown, hit: Record<string, unknown>, forced: Place[], outcome: string[], fails = false) => obj({
    hurdle: text(90, 3),
    ...(locks.length && { opens_door: forced.length ? { enum: forced.map((o) => o.name) } : { const: '-' } }), ...(forced.length && { door_after: { enum: ['broken', 'unlocked'] } }),
    force, outcome: { enum: outcome }, secret: { type: 'boolean' }, ...(keyed.length && !fails && { doors_after: obj(Object.fromEntries(keyed.map((o) => [o.name, { enum: o === here ? ['locked_from_outside', 'locked_from_inside', 'open'] : ['locked', 'open'] }]))) }), ...(p && !fails && force !== BLAST && { later: left(w, [...items, ...pockets, ...fetch], p) }), ...(rooms.length && !fails && { shuts_in: { enum: ['-', ...rooms.map((o) => o.name)] } }), ...hit,
    ...(corpses.length && { bodies: list({ anyOf: corpses.map(({ x, done, parts }) => obj({ who: { const: x.name }, done: done.length ? list({ enum: done }, 2) : list({ enum: ['-'] }, 0), ...(parts.length && { takes: list(obj({ part: { enum: parts }, qty: int(1, Math.max(1, Math.min(20, Math.ceil(a.minutes / 6)))) }), 3) }) })) }, corpses.length) }),
    effects: fails ? { ...losses, items: { anyOf: losses.items.anyOf.filter((k) => !GAINS.includes(k.properties.kind.const)) } } : changes,
    endsIn: { anyOf: [{ enum: [here.name, ...(forced.length ? reachable(forced) : far)] }, ...(p && w.places.length < MOST_PLACES && (forced.length || !locks.includes(here)) ? [obj({ name: text(28, 3), description: text(200, 10), ground: { enum: GROUNDS }, indoor: { type: 'boolean' } })] : [])] },
    weight: int(0, 3), result: text(260, 15), dead_now: list(reach.length ? { enum: reach.map((o) => o.name) } : { enum: ['-'] }, Math.min(reach.length, 12)),
    // Counted after the text: before it the model notes down what is picked up on the way as well.
    ...(ledger.length && !fails && { has_after: obj(Object.fromEntries(ledger.map((l) => [l.key, int(0, Math.min(50, l.had + l.there))]))) }),
    // What somebody finds in a drawer comes up while the text is written, so it is asked for afterwards, or it would be there in words only.
    ...(after && !fails && { pocketed: list(text(28, 3), 4) }),
  });
  // Nobody in reach of a fire or an explosion is forgotten: each has to be decided on.
  const each = obj(Object.fromEntries(reach.map((o) => [o.name, { enum: BLASTS.filter((h) => w.rules.death || (h !== 'killed' && h !== 'dying')) }]))), burnt = reach.length ? { hits: each } : {};
  const struck = (deadly: boolean) => (reach.length ? { people: fates(w, near.length ? [...near, ...beside.filter((o) => o.locked)] : reach, !!p, true, p, { gentle: a.gentle, deadly }) } : {}), hit = struck(SELF.test(a.what)), all = ['easy_works', risky, 'impossible_fails'];
  // Without a key a door only gives way where the die lets it. What the form does not offer, the text cannot claim.
  const shapes = [shape({ const: 'none' }, hit, [], lost ? ['easy_works'] : ['easy_works', risky]), shape({ const: 'none' }, struck(true), [], lost ? [risky, 'impossible_fails'] : ['impossible_fails'], true), shape(BLAST, burnt, [], all),
    ...(locks.length && (!p || !lost) ? [shape({ const: 'none' }, hit, locks, p ? [risky] : all), shape(BLAST, burnt, locks, p ? [risky] : all)] : [])];
  // Somebody who goes for a lock is told where there is none. An act that names no door means the one of this room.
  const free = OPENS.test(a.what) ? [here, ...within(w, here, steps, p)].filter((o) => o && !o.locked && !keyed.includes(o)) : [], said = free.filter((o) => speaks(a.what, o.name)), loose = said.length ? said : free.filter((o) => o === here);
  const secretly = (knows?: string[]) => (p && !knows?.includes(p.id) ? ` [${t.gm.unknown}]` : '');
  const thing = (i: Item) => `${i.qty}x ${itemName(w, i, p)}${i.taint && !(p && i.taint.knows.includes(p.id)) ? ` [${t.items.tainted}${secretly(i.taint.knows)}]` : ''}`;
  const { hits, endsIn: ends, later, shuts_in, has_after: counted, pocketed = [], doors_after: doors, hurdle: _, ...r } = await ask<Omit<Verdict, 'endsIn' | 'doors_after'> & { endsIn: string | Found; shuts_in?: string; has_after?: Record<string, number>; pocketed?: string[]; doors_after?: Record<string, string>; hits?: Record<string, Fate['body']>; hurdle?: string; later?: { goes_off: 'never' | 'as_before' } | Omit<Extract<Effect, { kind: 'trap' }>, 'kind'> }>({
    system: t.judge({ premise: w.premise, tone: w.tone, places: w.places.map((o) => o.name), death: w.rules.death, kids: withKids(w) }),
    user: t.judgeAsk({
      place: [`${here.name}.`, here.description, ...here.facts].join(' '), exits: exitsOf(w, here, p), locks: locks.map((o) => o.name), open: loose.map((o) => `${o.name}${o.locked === undefined ? ` (${t.door.none})` : ''}`), keys: keyed.map((o) => `${o.name} (${o.locked ? t.door.shut : t.door.open}${inSight.includes(o) ? `, ${t.door.lies}` : ''})`), beyond: far.filter((n) => !names(w, here.exits).includes(n)), present: near.filter((o) => o !== p).map((o) => `${o.name} (${sketch(w, o)})`), next: beside.map((o) => t.gm.at(`${o.name} (${[...stateOf(w, o, true), bodyText(w, o)].join(', ')})`, place(w, o.placeId)!.name)),
      dead: can.map(({ x, done, parts }) => `${x.name} (${bodyLook(w, x)}, ${t.gm.died(x.how ?? x.cause ?? '')}${done[0] === 'found' ? `, ${t.gm.unknown}` : ''}${done.length || parts.length ? `; ${t.gm.can([...done, ...parts].join(', '))}` : ''}${p && done[0] !== 'found' && !hasBlade(w, p) && stageOf(w, x) !== 'bones' ? `; ${t.gm.noBlade}` : ''})`), traps: traps.map((x) => `${x.what}${secretly(x.knows)}`),
      things: items.map(thing).join(', ') || t.nothing, fetch: fetch.map((i) => t.gm.at(thing(i), place(w, i.placeId)!.name)).join(', '), person: p ? `${p.name} (${sketch(w, p)})` : t.nobody, what: a.what, minutes: a.minutes,
    }),
    schema: { anyOf: shapes }, maxTokens: 760 + 45 * Math.min(reach.length, 12), temperature: 0.3, signal, think: config.think,
  });
  // The text and the world have to agree on where somebody is. Nobody gets into a room that is locked for them, and whoever goes into another one and does not come back is there.
  const trips = p && !p.bound && !lockedIn(p) ? enters(r.result, w.places.filter((o) => o !== here).map((o) => o.name)) : [], through = w.places.filter((o) => o.name === r.opens_door && !r.outcome?.endsWith('fails'));
  const walks = within(w, here, Infinity, p, [...ready, ...through]), barred = trips.map((x) => w.places.find((o) => o.name === x.name)!).find((o) => !walks.includes(o) && within(w, here, Infinity, p, w.places).includes(o));
  if (p && barred) return { force: 'none', outcome: 'impossible_fails', people: [], bodies: [], effects: [], secret: false, weight: 0, luck, result: `${t.event.findsLocked(p.name, here.locked && !hasKey(w, p, here) ? here.name : barred.name)}.`, endsIn: here.name };
  const trip = trips.at(-1), end = trip && !trip.back && ends === here.name && !r.outcome?.endsWith('fails') && walks.some((o) => o.name === trip.name) ? trip.name : ends;
  // Whoever locks this door from outside stands outside, wherever the form puts them.
  const endsIn = end === here.name && doors?.[here.name] === 'locked_from_outside' ? ways(w, here, p).find((o) => !keyed.includes(o))?.name ?? end : end;
  // The same line twice is the model stuttering, and hiding something is no trap.
  r.effects = r.effects.filter((e, i) => r.effects.findIndex((x) => JSON.stringify(x) === JSON.stringify(e)) === i);
  const hides = !!later && 'what' in later && later.item !== '-' && HIDES.test(a.what) && !SETS.test(a.what) && !TRAPS.test(a.what);
  if (hides && !r.effects.some((e) => e.kind === 'puts' && e.name === later.item)) r.effects.push({ kind: 'puts', name: later.item, qty: 1, place: later.place, hidden: true });
  const aims = near.filter((o) => o !== p && named(o.name).test(a.what)), clauses = a.what.split(/[,.;]|(?<!\p{L})(?:und|and)(?!\p{L})/iu);
  const edible = (n: string) => [...items, ...around].some((i) => title(i) === n && MEAL.has(i.kind));
  for (const { n, key, had, there } of counted ? ledger : []) {
    let end = counted![key] ?? had; const of = (...kinds: Effect['kind'][]) => r.effects.reduce((sum, e) => sum + (kinds.includes(e.kind) && 'name' in e && 'qty' in e && e.name === n ? e.qty : 0), 0), drop = (...kinds: Effect['kind'][]) => { r.effects = r.effects.filter((e) => !(kinds.includes(e.kind) && 'name' in e && e.name === n)); };
    // What goes under a jacket is not hidden in the room.
    if (!PUTS.test(a.what) && end > had) drop('puts');
    // "One loaf each": nobody gets more of it at once than the act speaks of.
    const most = numberOf(a.what, n); if (most) r.effects = r.effects.map((e) => (e.kind === 'gives' || e.kind === 'puts' || e.kind === 'item_gone') && e.name === n && e.qty > most ? { ...e, qty: most } : e);
    // Whoever takes one along does not lay it back in the same breath. And where the act says who gets what, nobody gets something else.
    if (most && end > had && end + of('gives', 'puts', 'item_gone') > had + most) r.effects = r.effects.filter((e) => !(e.kind === 'puts' && e.name === n && there && !e.hidden && (e.place ?? here.name) === here.name));
    r.effects = r.effects.filter((e) => { const aimed = e.kind === 'gives' && e.name === n ? clauses.filter((c) => named(e.to).test(c)) : []; return !aimed.some((c) => ledger.some((l) => l.n !== n && speaks(c, l.n))) || aimed.some((c) => speaks(c, n)); });
    // The model likes to note down what is handed over as used up or put away as well. Where nothing is fetched, the numbers have to add up, and what is too much was the same piece.
    const fetches = GETS.test(a.what) && there > 0, given = of('gives'), put = of('puts'), gone = of('item_gone');
    if (!fetches && end + given + put + gone > had) {
      if (given && put && end + given + gone === had) drop('puts');
      else if (gone && (given || put || end + gone > had)) { const left = Math.max(0, had - end - of('gives', 'puts')); if (left || given || put) { drop('item_gone'); if (left) r.effects.push({ kind: 'item_gone', name: n, qty: Math.min(left, gone) }); } if (given && end + given === had) drop('puts'); }
    }
    // "All my food" is all of it, and whoever says they drink one has one less.
    if (allOfIt(a.what) && end && of('puts') && !of('gives', 'item_gone')) { drop('puts'); end = 0; }
    if (end && !of('item_gone') && edible(n) && speaks(a.what, n) && INGESTS.test(a.what) && INGESTS.test(r.result) && !r.effects.some((e) => e.kind === 'item_gone' && edible(e.name))) { end--; r.effects.push({ kind: 'item_gone', name: n, qty: 1 }); }
    // Nobody fetches more than they said, or anything at all where they only part with what they have.
    const out = of('gives', 'puts', 'item_gone'), qty = Math.max(0, Math.min(there, most ?? there, (!fetches && end <= had ? 0 : end) + out - had)), rest = had + qty - end - of('gives', 'puts', 'item_gone', 'broken');
    if (qty) r.effects.unshift({ kind: 'takes', name: n, qty, ...(near.some((o) => o !== p && named(o.name).test(a.what) && itemsOf(w, o.id).some((i) => title(i) === n)) && { pocket: true }) });
    // What is neither on them nor with anybody else has been eaten, if they say they eat, or lies where they put it.
    if (rest > 0 && !of('item_gone') && INGESTS.test(a.what) && edible(n)) r.effects.push({ kind: 'item_gone', name: n, qty: rest });
    else if (rest > 0 && GIVES.test(a.what) && speaks(a.what, n) && aims.length === 1 && !of('gives', 'puts', 'item_gone', 'broken')) r.effects.push({ kind: 'gives', name: n, qty: rest, to: aims[0]!.name });
    else if (rest > 0 && PUTS.test(a.what) && !of('gives', 'puts', 'item_gone', 'broken')) { const like = r.effects.find((e) => e.kind === 'puts'); r.effects.push({ kind: 'puts', name: n, qty: rest, hidden: false, ...(like?.kind === 'puts' && { place: like.place, hidden: like.hidden }) }); }
  }
  for (const name of pocketed) {
    const there = around.map(title).find((n) => alike(n, name)); if (!/\p{L}{3}/u.test(name) || (p && itemsOf(w, p.id).some((i) => alike(itemName(w, i, p), name))) || r.effects.some((e) => 'name' in e && (e.kind === 'item_new' || e.kind === 'food_new' || e.kind === 'takes') && alike(e.name, name))) continue;
    r.effects.push(there ? { kind: 'takes', name: there, qty: 1 } : { kind: 'item_new', name, qty: 1, type: 'tool', found: true });
  }
  // Whoever bolts a door shuts in everybody behind it, also those the act was not about.
  const room = rooms.find((o) => o.name === shuts_in), kept = room ? present(w, room.id).filter((o) => o !== p).map((o): Fate => { const f = r.people?.find((x) => x.who === o.name); return f && f.state !== 'same' ? f : { who: o.name, body: 'unharmed', saw_who: !r.secret, ...f, state: 'locked_in' }; }) : [];
  if (kept.length) r.people = [...(r.people ?? []).filter((f) => !kept.some((k) => k.who === f.who)), ...kept];
  // A bolted door is no trap, and neither is somebody who lies in wait. The model likes to make one of both, with a charge nobody has touched.
  const set = later && 'what' in later && !hides && !r.effects.some((e) => e.kind === 'poison') ? { ...later, item: speaks(`${a.what} ${r.result} ${later.what}`, later.item) ? later.item : '-' } : undefined;
  const lurks = LURKS.test(a.what) && !SETS.test(a.what) && !PUTS.test(a.what.replace(MYSELF, ''));
  const waits = set && !lurks && (speaks(a.what, set.item) || (!room && !living(w).some((o) => named(o.name).test(set.what)))) ? set : undefined;
  // Whoever smashes the lock of an open door has smashed it all the same.
  const smashed = p && !r.opens_door?.match(/\p{L}/u) && !r.outcome?.endsWith('fails') && LOCK.test(a.what) && LOCK.test(r.result) && sentences(r.result).some((s) => BURST.test(s) && !NOT.test(s)) ? loose.find((o) => o.locked === false) : undefined;
  if (smashed) Object.assign(r, { opens_door: smashed.name, door_after: 'broken' });
  // A text that locks a door nobody can lock here says at least that it is only shut.
  if (p && loose[0] && !room && !Object.values(doors ?? {}).some((now) => now !== 'open') && sentences(r.result).some((s) => SHUTS.test(s) && !NOT.test(s))) r.result = `${r.result} ${loose[0].locked === undefined ? t.door.onlyShut(loose[0].name) : t.door.noKey(loose[0].name)}`;
  return {
    ...r, luck, ...(doors && { doors_after: Object.fromEntries(Object.entries(doors).map(([o, now]) => [o, now === 'open' ? 'open' as const : 'locked' as const])) }), ...(typeof endsIn === 'string' ? { endsIn } : { endsIn: endsIn.name, newPlace: endsIn }),
    // What still waits is no trace that everybody can read, and the charge in it is not a second one in the pocket. Poison waits by itself.
    ...(waits && { effects: [...r.effects.filter((e) => e.kind !== 'fact_new' && !(e.kind === 'puts' && e.name === waits.item) && (e.kind !== 'item_new' || waits.item === '-')), { kind: 'trap' as const, ...waits, ...(waits.goes_off === 'after_minutes' && { minutes: minutesIn(a.what) ?? minutesIn(r.result) ?? waits.minutes }) }] }),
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
  // An unborn child does not always survive what is done to its mother, and violence can leave her with one.
  if (o.pregnant && w.rules.death && (body === 'badly_injured' || body === 'tortured' || body === 'dying') && random(w) < 0.35) out.push(...miscarry(w, o));
  if (body === 'assaulted' && by && by !== o) conceive(w, by, o, false, true);
  switch (f.state) {
    case 'bound': o.bound = true; letGo(w, o); break;
    // With the key in hand it is the door that locks, for everybody.
    case 'locked_in': { const room = place(w, o.placeId)!; if (room.locked !== undefined && hasKey(w, by, room)) setDoor(w, room, 'locked'); else o.locked = room.id; break; }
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
  const here = place(w, a.placeId);
  return JSON.stringify([[here, ...(here?.exits ?? []).map((e) => place(w, e))].map((o) => o?.locked), w.people.filter((p) => names.has(p.name) || p === by).map((p) => [p.alive, p.placeId, p.sleeping, p.bound, p.locked, p.out, p.carriedBy, Math.round(p.health / 10), p.body?.lies, p.body?.marks, p.body?.left]),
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

/** Whether something is told or done here that has no place where children are. The forms do not offer it, and this holds where it turns up all the same. */
function forbidden(w: World, story: string, near: Person[], fates: Fate[], by: Person | null = null): boolean {
  const hit = fates.flatMap((f) => { const o = living(w).find((x) => x.name === f.who); return o ? [{ o, f }] : []; });
  return unfit(w, story, near, hit.filter(({ f }) => f.body !== 'unharmed' && f.body !== 'treated').map(({ o }) => o)) || hit.some(({ o, f }) => (f.body === 'assaulted' && (!grown(o) || present(w, o.placeId).some((x) => !grown(x)) || (!!by && by !== o && !mayLove(w, by, o)))) || (f.body === 'tortured' && !grown(o)));
}

/** Makes a verdict true: only for those the act can reach, and nobody learns more than they could notice. */
export function enact(w: World, a: Act, v: Verdict): WorldEvent[] {
  const t = texts(w.language), here = place(w, a.placeId) as Place, by = person(w, a.by) ?? null, p = a.trap ? null : by, blast = !!v.force && v.force !== 'none';
  if (forbidden(w, `${a.what} ${v.result}`, present(w, here.id), v.people ?? [], p)) {
    if (!p) return [];
    remember(p, w.t, t.family.stopped, 1); p.doing = t.doing.watching;
    return [{ t: w.t, kind: 'action', placeId: here.id, actorId: p.id, targetId: null, text: t.family.nothing(p.name), weight: 0 }];
  }
  const beside = new Set(here.exits), touched = new Map<Person, Fate>(), open = w.places.filter((o) => !o.locked);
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
  const told = abused.length ? t.assaults(p?.name ?? null, abused.join(', ')) : bare ? t.body_.noBlade(p.name) : peopled(onlyNow(blast ? v.result : calm(v.result)), room.some((o) => o !== p));
  // A list of the dead that names everybody here, also those nobody has touched, was only filled in.
  const count = near.every((o) => v.dead_now?.includes(o.name)) && near.some((o) => !GRAVE.has(touched.get(o)?.body)) ? [] : v.dead_now ?? [];
  const agreed = agree(w, told, near, dies, meant(w, told, worst, p, a.what), near.filter((o) => count.includes(o.name) && (GRAVE.has(touched.get(o)?.body) || (o === p && SELF.test(a.what)))));
  const acted = onlyTheAct(w, agreed, p, new Set([...dies, ...[...touched].filter(([, f]) => f.body !== 'unharmed' || f.state !== 'same').map(([o]) => o)]), v.effects.flatMap((e) => (e.kind === 'takes' || e.kind === 'gives' || e.kind === 'puts' ? [e.name] : [])));
  // A key that lies here and turns in a door is in their hand from then on.
  if (p && !failed) for (const o of handy(w, p)) if ((o.locked && v.endsIn === o.name) || (v.doors_after?.[o.name] && (v.doors_after[o.name] === 'locked') !== o.locked)) transfer(w, visibleItems(w, p).find((i) => i.opens === o.id)!, 1, { ownerId: p.id });
  // Who locks up from outside has the key in their hand then, so it cannot be left behind that door, and the text says so. Hidden afterwards it may be.
  const held = p && !failed ? doorsOf(w, p, within(w, here, stepsIn(a.minutes), p)).filter((o) => v.doors_after?.[o.name]) : [], outside = held.includes(here) && v.doors_after?.[here.name] === 'locked' && v.endsIn !== here.name;
  const sounds = sound(w, a, v), stays = outside ? sounds.filter((e) => e.kind === 'puts' && (e.place ?? here.name) === here.name && w.items.some((i) => i.opens === here.id && i.name === e.name)) : [], changes = sounds.filter((e) => !stays.includes(e));
  const story = stays.length ? [...sentences(acted).filter((s, i) => !i || !isKey(s)), t.door.keeps(p!.name)].join(' ') : acted;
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
    for (const d of new Set(b.done)) if (done.includes(d) && (d !== 'opened' || b.takes?.length || CUTS.test(`${a.what} ${v.result}`))) doTo(w, x, d, p, knows);
    if (stageOf(w, x) === 'gone') delete x.carriedBy;
  }
  // Sometimes the piece cut off a body is only written down as food, or as some other thing. It comes from the body all the same.
  const piece = p && !failed && !(v.bodies ?? []).some((b) => b.takes?.length) ? v.effects.find((e) => (e.kind === 'food_new' || (e.kind === 'item_new' && FLESH.test(e.name))) && ofBody(w, here.id, e.name)) : undefined;
  if (piece && 'qty' in piece && !itemsOf(w, p!.id).some(human)) { const x = lying.filter((o) => deeds(w, o, p!, a.minutes).parts.includes('flesh')).sort((o, q) => Number(named(q.name).test(story)) - Number(named(o.name).test(story)))[0]; if (x) takePart(w, x, 'flesh', piece.qty, p, knows); }
  const door = failed || !v.opens_door ? undefined : w.places.find((o) => o.name === v.opens_door && (!!o.locked || (o.locked === false && v.door_after === 'broken')));
  if (door) {
    setDoor(w, door, v.door_after === 'unlocked' ? 'open' : 'broken'); if (v.door_after !== 'unlocked' && !door.facts.includes(t.door.broken)) door.facts = [...door.facts, t.door.broken].slice(-6);
    if (door !== here) for (const o of present(w, door.id)) if (!o.sleeping) { remember(o, w.t, t.memory.doorGivesWay(door.name), 4); o.nextAt = Math.min(o.nextAt, w.t + 1); }
  }
  // A charge that has gone off is gone, whatever else was written down.
  if (p && v.force === 'explosion') for (const i of itemsOf(w, p.id)) if (i.kind !== 'food' && i.kind !== 'drink' && speaks(a.what, i.name) && !changes.some((e) => 'name' in e && e.name === itemName(w, i, p))) useUp(w, i, 1);
  events.push(...applyEffects(w, changes, here.id, p, knows));
  // A fire burns on. Unless somebody puts it out, it is decided once more what it does to those who are still there.
  if (v.force === 'fire' && !a.trap?.fire) (w.traps ??= []).push({ id: newId(w, 't'), what: t.fire(here.name), placeId: here.id, by: a.by, knows: near.filter((o) => !o.sleeping).map((o) => o.id), at: w.t + 10, fire: true });
  // Whoever dies of their own act leaves behind what they got by it.
  if (p && !p.alive) for (const i of itemsOf(w, p.id)) Object.assign(i, { ownerId: null, placeId: p.placeId });
  if (p?.alive) {
    // What is done in secret does not show.
    if (v.secret) p.doing = t.doing.hiding;
    const went = arrive(w, p, v.endsIn, v.newPlace, open.filter((o) => o.locked)), to = place(w, p.placeId)!;
    if (went.length) for (const [o, f] of touched) if (ALONG.has(f.state) && o.alive && o.placeId === here.id) travel(w, o, to);
    events.push(...went);
    // Last of all, wherever they are now: whoever goes in and locks up sits behind a locked door.
    if (!failed && !v.people?.some((f) => f.state === 'locked_in')) for (const [name, now] of Object.entries(v.doors_after ?? {})) {
      const o = held.find((x) => x.name === name) ?? [here, ...here.exits.map((e) => place(w, e))].find((x) => x?.name === name); if (!o || o.locked === undefined || o.locked === (now === 'locked') || (!held.includes(o) && !hasKey(w, p, o))) continue;
      setDoor(w, o, now); for (const x of present(w, o.id)) if (x !== p && !x.sleeping && o !== here) { remember(x, w.t, (o.locked ? t.memory.lockedOutside : t.memory.unlockedOutside)(o.name), 3); x.nextAt = Math.min(x.nextAt, w.t + 2); }
    }
  }
  return events;
}

/** Words that make an event hang on what somebody wants, thinks or feels: "everybody who wants to protect her". */
const MINDS = /(?<!\p{L})(?:will|wollen|möchten?|vorha(?:t|ben)|plan(?:t|en)|denk(?:t|en)|glaub(?:t|en)|hass(?:t|en)|lieb(?:t|en)|mag|mögen|wer|jeder|die, die|alle,? die|wants?|plans?|thinks?|believes?|hates?|loves?|who|whoever)(?!\p{L})/iu;
/** Something happens to the world: sent by the user or by the director. */
export async function happen(w: World, wish: string, origin: 'god' | 'world', signal?: AbortSignal): Promise<WorldEvent[]> {
  const t = texts(w.language), all = living(w), refuse = (): WorldEvent[] => { if (origin === 'god') throw new UserError('minors'); return []; };
  if (improper(wish, minors(w).map((k) => k.name))) return refuse();
  const space = w.places.length < MOST_PLACES;
  const r = await ask<{ new_places?: (Site & { next_to: string; locked: boolean })[]; asks_for_new_place?: boolean; event: string; where: string; people?: Fate[]; effects: Effect[]; dead_now?: string[] }>({
    system: t.happen({ ...w, kids: withKids(w) }),
    user: t.happenAsk({ when: when(w, w.t), wish, minds: MINDS.test(wish) ? all.map((p) => `${p.name}${t.who(p) && ` (${t.who(p)})`}: ${[...new Set([urgeOf(w, p)?.text, p.goal, p.plan, ...p.memories.filter((m) => m.text.startsWith(t.memory.thought(''))).slice(-2).map((m) => m.text)])].filter(Boolean).join(' ')}`.slice(0, 600)) : [], places: w.places.map((o) => ({ name: o.locked ? `${o.name} (${t.door.shut})` : o.name, description: [o.description, ...o.facts].join(' '), present: present(w, o.id).map((p) => [p.name, ...stateOf(w, p, true)].join(' ')), dead: visibleDead(w, o.id).map((x) => `${x.name} (${bodyLook(w, x)})`), things: things(w, w.items.filter((i) => i.placeId === o.id), null) })) }),
    // Whether the event asks for a new place is settled first, so it does not end up as a sentence only.
    schema: obj({ ...(space ? { new_places: list(obj({ name: text(28, 3), next_to: { enum: w.places.map((p) => p.name) }, description: text(200, 10), ground: { enum: GROUNDS }, indoor: { type: 'boolean' }, size: int(1, 3), locked: { type: 'boolean' } }), Math.min(2, MOST_PLACES - w.places.length)) } : { asks_for_new_place: { type: 'boolean' } }), where: { enum: [...w.places.map((p) => p.name), t.everywhere] }, ...(all.length && { people: fates(w, all, false, false) }), effects: effects(w, w.items.filter((i) => i.placeId), null, true), event: text(420, 10), ...(all.length && { dead_now: list({ enum: all.map((o) => o.name) }, Math.min(all.length, 12)) }) }), maxTokens: 900 + 40 * Math.min(all.length, 12), temperature: 0.6, signal,
  });
  const spot = w.places.find((p) => p.name === r.where); if (forbidden(w, `${wish} ${r.event}`, spot ? present(w, spot.id) : all, r.people ?? [])) return refuse();
  if (r.asks_for_new_place && origin === 'god') throw new UserError('places_full');
  const isNew: { place: Place; next: Place }[] = [];
  for (const { next_to, locked, ...s } of r.new_places ?? []) { const next = w.places.find((o) => o.name === next_to)!; if (w.places.some((o) => o.name.toLowerCase() === s.name.toLowerCase())) continue; const { place: o } = addPlace(w, s, [next]); if (locked) o.locked = true; isNew.push({ place: o, next }); }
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
  for (const n of isNew) for (const o of present(w, n.next.id)) if (!o.sleeping && !near.includes(o)) { remember(o, w.t, t.memory.placeAppears(n.place.name, n.next.name), 4); o.nextAt = Math.min(o.nextAt, w.t + 2); }
  return [...out, ...applyEffects(w, r.effects, at?.id ?? w.places[0]!.id, null)];
}

/** A place in the words of the user becomes one this world can use. Whatever they set themselves is not up to the model. */
export async function inventPlace(w: World, wish: string, set: Partial<Site>, next: Place[], always: boolean, signal?: AbortSignal): Promise<Site & { notice?: string }> {
  const t = texts(w.language), fixed = <T>(v: T | undefined, or: unknown) => (v === undefined ? or : { const: v });
  return ask<Site & { notice?: string }>({
    system: t.invent(withKids(w)), user: t.inventPlace({ premise: w.premise, places: w.places.map((o) => ({ name: o.name, description: o.description })), wish, next: next.map((o) => o.name), always }),
    schema: obj({ name: fixed(set.name, text(28, 3)), indoor: fixed(set.indoor, { type: 'boolean' }), ground: fixed(set.ground, { enum: GROUNDS }), size: fixed(set.size, int(1, 3)), description: prose(260, 25), props: list({ enum: FURNITURE }, 7, 1), ...(!always && { notice: text(220, 15) }) }), maxTokens: 700, temperature: 0.3, signal,
  });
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
  const fit = grown(p) ? (s: string) => s : childlike;
  p.self = fit(r.self); p.plan = fit(r.plan);
  if (r.limits?.trim().length > 20) p.limits = fit(r.limits.trim());
  p.memories = [...p.memories.filter((m) => m.t < p.reflectedAt || m.weight >= 2.5), ...r.keep.map((x) => ({ t: w.t, text: fit(x), weight: 3, turn: p.turn }))].sort((a, b) => a.t - b.t);
  for (const m of r.people) { const o = w.people.find((x) => x.name === m.who && x.id !== p.id); if (o) relate(w, p, o, m.change, grown(o) ? fit(m.view) : childlike(m.view)); }
  p.reflectedAt = w.t;
}

export type Chapter = { title: string; text: string; tension: number; turning: string };
export const narrate = (w: World, events: WorldEvent[], before: string, signal?: AbortSignal) => {
  const t = texts(w.language), name = (id: string | null) => person(w, id)?.name ?? '';
  // What was only set, like a number or a rule, did not happen to anybody.
  const log = events.filter((e) => e.kind !== 'god' || e.weight > 0).map((e) => `${when(w, e.t)} [${place(w, e.placeId)?.name ?? t.everywhere}] ${e.kind === 'speech' ? t.log.said(name(e.actorId), e.targetId ? name(e.targetId) : null, e.text) : e.kind === 'relation' ? t.log.relation(name(e.actorId), name(e.targetId), e.text, `${(e.delta ?? 0) > 0 ? '+' : ''}${e.delta}`) : e.text}`).join('\n');
  return ask<Chapter>({ system: t.narrate(w.premise, withKids(w)), user: t.narrateAsk(before, log), schema: obj({ title: text(80, 4), text: text(1400, 40), tension: int(0, 100), turning: text(260, 0) }), maxTokens: 900, temperature: 0.5, signal });
};

/* ---------- inventing a scenario ---------- */

export type Draft = {
  language: Language; title: string; premise: string; tone: string; startMinute: number; setting?: Setting; rules: World['rules'];
  places: { name: string; description: string; indoor: boolean; ground: Place['ground']; size: number; props: string[]; exits: string[]; facts: string[]; lock?: { key: KeySpot | null } }[];
  people: { name: string; age: number; gender?: Gender; role: string; character: string; goal: string; secret: string; limits?: string; voice: string; place: string; parents?: string[]; partner?: { name: string; as: Bond }; pregnant?: number }[];
  items: { name: string; kind: ItemKind; qty: number; place: string; hidden: boolean }[];
  relations: { from: string; to: string; value: number; note: string }[];
};
export type InventStage = 'world' | 'people' | 'things';

/** Ideas in which somebody is pregnant. */
const EXPECTS = /schwanger|(?<!\p{L})erwarte\p{L}*(?!\p{L})[^.!?]*(?:kind|baby|zwilling|nachwuchs)|unterwegs|pregnan|expecting|(?<!\p{L})due(?!\p{L})|on the way/iu;
const noStop = (s: string) => s.replace(/\.$/, '');
/** "Dr. Anna Berger" is called Anna. */
const firstName = (s: string) => { const words = s.trim().split(/\s+/), i = words.findIndex((x) => !/^(?:dr|prof|doktor|doctor|professor|herr|frau|mr|mrs|ms)\.?$/i.test(x)); return words[Math.max(i, 0)]!; };

/**
 * Settles who belongs to whom, where the idea speaks of a family or of somebody pregnant, and tells it in sentences. It is a
 * short question of its own, because next to all the things of a world the model mixes people up. Whoever could be a parent
 * and who could have a partner is settled here, and two are only a couple if both answers say so.
 */
export async function families(idea: string, people: Draft['people'], language: Language, signal?: AbortSignal): Promise<string[]> {
  const t = texts(language), carriers = EXPECTS.test(idea) ? people.filter(mayCarry) : [], adults = people.filter(grown);
  if (people.length < 2 ? !carriers.length : !ofFamily(idea) && !carriers.length) return [];
  const one = (p: Draft['people'][number]) => {
    const names = (l: Draft['people']) => ({ enum: ['-', ...l.map((o) => o.name)] }), older = people.filter((o) => o.age - p.age >= APART);
    // Mother and father are two questions: asked for a list of parents, the model puts in everybody who is old enough.
    return obj({ mother: names(older.filter((o) => o.gender === 'woman')), father: names(older.filter((o) => o.gender === 'man')), partner: names(grown(p) ? adults.filter((o) => o !== p) : []), as: { enum: ['none', ...(grown(p) ? BONDS : [])] }, ...(carriers.includes(p) && { pregnant: int(0, 9) }) });
  };
  const { people: r } = await ask<{ people: Record<string, { mother: string; father: string; partner: string; as: Bond | 'none'; pregnant?: number }> }>({ system: t.inventReader, user: t.inventFamily(idea, people, carriers.length > 0), schema: obj({ people: obj(Object.fromEntries(people.map((p) => [p.name, one(p)]))) }), maxTokens: 90 * people.length + 100, temperature: 0.2, signal });
  const by = (n?: string) => people.find((p) => p.name === n), said: string[] = [], told = bloodIn(idea, people.map((p) => p.name)).filter((x) => by(x.parent)!.age - by(x.child)!.age >= APART);
  for (const p of people) {
    const mate = by(r[p.name]?.partner), mine = told.filter((x) => x.child === p.name).map((x) => x.parent), same = (n: string) => mine.some((m) => by(m)!.gender === by(n)!.gender);
    // What the idea says in plain words holds. "Tom's mother" is not the mother of his wife as well, which the model likes to think.
    const l = [by(r[p.name]?.mother), by(r[p.name]?.father)].flatMap((o) => o?.name ?? []).filter((n) => !same(n) && (mine.includes(n) || !told.some((x) => x.parent === n && x.child === mate?.name)));
    if (mine.length + l.length) p.parents = [...mine, ...l].slice(0, 2);
  }
  for (const a of people) {
    const x = r[a.name], b = by(x?.partner), as = x?.as === 'none' ? 'couple' : x?.as;
    if (b && as && !a.partner && !b.partner && r[b.name]?.partner === a.name && !sameBlood(people, a.name, b.name)) { a.partner = { name: b.name, as }; b.partner = { name: a.name, as }; said.push(t.inventTies[as](a.name, b.name)); }
    if (x?.pregnant) { a.pregnant = x.pregnant; said.push(t.inventTies.pregnant(a.name)); }
  }
  for (const p of people) {
    // Two mothers or two fathers: only one of them fits the question, the other one is who she or he is married to.
    const a = p.parents?.length === 1 ? by(p.parents[0]) : undefined, b = a?.partner?.as === 'married' ? by(a.partner.name) : undefined;
    if (a && b && a.gender === b.gender && b.age - p.age >= APART) p.parents = [a.name, b.name];
    if (p.parents) said.push(t.inventTies.child(p.name, p.parents));
  }
  return said;
}

export async function invent(idea: string, count: number, language: Language, onStage: (s: InventStage) => void, signal?: AbortSignal): Promise<Draft> {
  const t = texts(language); let system = t.invent(childrenIn(idea).some((k) => !k.adult));
  onStage('world');
  // First the plan, then every place on its own, knowing its neighbours. In one go the model tends to stop after the first room.
  const about = { title: text(50, 3), premise: prose(900, 60), tone: prose(90, 5), startHour: int(6, 20), supplies: { type: 'boolean' }, setting: { enum: SETTINGS } }, title = { type: 'string', pattern: '^[A-ZÄÖÜ][A-Za-zÄÖÜäöüßé]{1,17}( [A-Za-zÄÖÜäöüßé]{2,14}| [0-9]{1,3})?$' };
  const callers = list(obj({ name: text(16, 2), gender: { enum: ['man', 'woman'] } }), 12);
  const draw = () => ask<{ title: string; premise: string; tone: string; startHour: number; supplies: boolean; setting: Setting; places: string[] }>({
    system, user: t.inventWorld(idea, count), schema: { anyOf: [obj({ ...about, oneRoom: { const: true }, places: list(title, 1, 1) }), obj({ ...about, oneRoom: { const: false }, places: list(title, 8, 4) })] }, maxTokens: 1000, temperature: 0.6, signal,
  });
  // Who has a name is a question of its own, next to the plan: at the end of it the model forgets them now and then. Asked three times, one of them has them.
  const callsOf = () => ask<{ named?: { name: string; gender: Gender }[] }>({ system, user: t.inventNames(idea), schema: obj({ named: callers }), maxTokens: 400, temperature: 0.2, signal });
  let [plan, ...calls] = await Promise.all([draw(), callsOf(), callsOf(), callsOf()]);
  // Now and then the model slips into another language, and everything after this would follow it.
  if ([plan.premise, ...plan.places].some((x) => (languageOf(x) ?? language) !== language)) plan = await draw();
  // It also makes another deed of what the idea says, and everybody would live by it.
  plan.premise = faithful(plan.premise, idea) || idea.slice(0, 900);
  if (plan.setting === 'rock' && buried(idea)) plan.setting = 'cellar';
  const titles = [...new Set(plan.places)], pairs = titles.flatMap((a, i) => titles.slice(i + 1).map((b) => `${a} | ${b}`));
  // Asked about every room, the model locks all of them as soon as nobody gets out. So it is only asked about those the idea can mean.
  const may = LOCKS.test(idea) && titles.length > 1 ? lockable(idea, titles) : [], locks = may.length > 0;
  const site = await ask<{ places: Record<string, Omit<Draft['places'][number], 'name' | 'exits' | 'facts' | 'lock'> & { locked?: boolean }>; paths: string[] }>({
    system, user: t.inventPlaces({ idea, premise: plan.premise, places: titles, locks }),
    schema: obj({ places: obj(Object.fromEntries(titles.map((n) => [n, obj({ description: prose(260, 25), indoor: { type: 'boolean' }, ground: { enum: GROUNDS }, size: int(1, 3), props: list({ enum: FURNITURE }, 7, 1), ...(may.includes(n) && { locked: { type: 'boolean' } }) })]))), paths: list({ enum: pairs.length ? pairs : ['-'] }, Math.min(pairs.length, titles.length + 3), Math.min(titles.length - 1, pairs.length)) }),
    maxTokens: 320 * titles.length + 300, temperature: 0.5, signal,
  });
  if (titles.every((n) => site.places[n]!.locked) && !EVERY.test(idea)) for (const n of titles) delete site.places[n]!.locked;
  const world = { ...plan, places: titles.map((name) => ({ name, ...site.places[name]! })) };
  if (world.places.length === 1) world.places[0]!.size = 3;
  world.places = world.places.map((o) => plausible(o, world.setting));
  const names = world.places.map((o) => o.name), somewhere = { enum: names };
  const head = t.inventHead({ idea, ...world });

  onStage('people');
  // Only names that really stand in the idea, each of them once.
  const known = [...introduced(idea), ...calls.flatMap((c) => c.named ?? [])].map((n) => ({ ...n, name: firstName(n.name) })).filter((n, i, l) => named(n.name).test(idea) && l.findIndex((x) => x.name === n.name) === i);
  const people: Draft['people'] = [], cast = seats(idea, count, known), young = cast.filter((c) => c.child);
  if (improper(idea, young.flatMap((c) => c.name ?? []))) throw new UserError('minors');
  system = t.invent(young.length > 0);
  // The gender comes before the name, so the name follows it.
  const Person = ({ gender: g, name, age, child }: (typeof cast)[number]) => obj({ gender: g ? { const: g } : { enum: ['man', 'woman'] }, name: name ? { const: name } : text(16, 2), age: age !== undefined ? { const: age } : child ? int(...child) : int(18, 90), role: text(60, 3), character: text(400, 20), voice: text(240, 10), goal: text(260, 10), limits: text(360, 30), secret: text(300, 10), place: somewhere });
  const kids = () => [...people.filter((p) => !grown(p)).map((p) => p.name), ...young.flatMap((c) => c.name ?? [])];
  while (people.length < count) {
    const who = cast.slice(people.length, people.length + 4);
    const r = await ask<{ people: Record<string, Draft['people'][number] & { gender: Gender }> }>({ system, user: t.inventPeople(head, people, who), schema: obj({ people: obj(Object.fromEntries(who.map((g, i) => [`person${i + 1}`, Person(g)]))) }), maxTokens: 600 * who.length, temperature: 0.65, signal });
    for (const p of Object.values(r.people)) if (people.length < count) {
      const first = firstName(p.name), fit = (x: string) => (grown(p) ? sheltered(x, kids()) : childlike(x));
      people.push({ ...p, role: noStop(fit(p.role)), character: fit(p.character), goal: fit(p.goal), secret: fit(p.secret), ...(p.limits && { limits: fit(p.limits) }), voice: fit(p.voice), name: people.some((x) => x.name === first) ? `${first} ${'BCDEFGH'[people.length % 7]}` : first });
    }
  }

  onStage('things');
  const who = { enum: people.map((p) => p.name) };
  const stock = (min: number) => list(obj({ name: text(34, 3), qty: int(1, 99), place: somewhere, hidden: { type: 'boolean' } }), 5, min);
  const need = world.supplies ? 1 : 0;
  const locked = world.places.filter((o) => o.locked).map((o) => o.name);
  const [ties] = await Promise.all([families(idea, people, language, signal), heed(idea, people, language, signal)]);
  const rest = await ask<{ relations: Draft['relations']; keys?: Record<string, { in_idea: boolean; at: string; hidden: boolean }> } & Record<ItemKind, Omit<Draft['items'][number], 'kind'>[]>>({
    system, user: t.inventThings(head, people, locked, ties),
    schema: obj({ ...(locked.length && { keys: obj(Object.fromEntries(locked.map((n) => [n, obj({ in_idea: { type: 'boolean' }, at: { enum: [...people.map((p) => p.name), ...names] }, hidden: { type: 'boolean' } })]))) }), food: stock(need), drink: stock(need), medicine: stock(0), weapon: stock(0), tool: stock(0), other: stock(1), relations: list(obj({ from: who, to: who, value: int(-80, 80), note: text(160, 5) }), Math.min(24, count * 2)) }),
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
  return translate({
    language, title: noStop(world.title), premise: world.premise, tone: noStop(world.tone), startMinute: world.startHour * 60, setting: world.setting,
    rules: { needs: world.supplies, death: true, director: 1, pace: 'normal', hungerFactor: 1, endDay: null },
    places: world.places.map(({ locked: shut, ...o }) => { const key = rest.keys?.[o.name]; return { ...o, exits: [...exits[o.name]!], facts: [], ...(shut && { lock: { key: key?.in_idea ? (people.some((p) => p.name === key.at) ? { person: key.at } : { place: key.at, hidden: key.hidden }) : null } }) }; }), people,
    // The key to a locked place comes with its lock. Another one that opens nothing would only fool people.
    items: ITEM_KINDS.flatMap((kind) => rest[kind].map((d) => ({ ...d, name: noStop(d.name), kind }))).filter((d) => !isKey(d.name) || !locked.length || !(/^(?:schlüssel|keys?)$/i.test(d.name) || locked.some((n) => d.name.toLowerCase().includes(n.toLowerCase())))),
    relations: rest.relations.filter((r) => r.from !== r.to).map((r) => ({ ...r, note: kids().some((n) => n === r.from || n === r.to) ? childlike(r.note) : sheltered(r.note, kids()) })),
  }, language, idea, signal);
}
