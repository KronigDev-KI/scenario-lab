/** What a person can do right now, and what happens when they do it. The model only picks; the rules decide. */
import { aware, bodyName, bodyOf, burden, close, deadAt, doTo, helpless, holders, human, itemName, learn, letGo, lift, liftable, lockedIn, might, nerve, rouse, sicken, soothe, spoiled, stageOf, travel, visibleDead } from './body.ts';
import { adopt, ASKS, endPregnancy, familyOf, infant, leave, mayAsk, mayConceive, mayEnd, mayLove, orphans, partnerOf, pupils, type Question, WAYS } from './family.ts';
import { type Texts, texts } from './i18n/index.ts';
import { speech, text, type Schema } from './llm.ts';
import { doorsOf, setDoor, ways } from './doors.ts';
import { barred, grown, improperOfChild, LOVES } from './minors.ts';
import { echoes, headsFor, namedIn, seriousIn } from './words.ts';
import { DAY, type Item, living, MOVES, type MoveId, type Person, type Place, type Trap, type World, type WorldEvent, clamp, hurt, itemsOf, place, present, random, relate, remember, transfer, useUp, visibleItems } from './world.ts';

export type Move = { sure?: 'no' | 'yes';
  /** What holds them back and whether they would hurt somebody now, settled before anything else. */ limit?: string; would_hurt?: 'yes' | 'no'; /** Settled before the choice of a weapon. */ would_kill?: 'yes' | 'no'; thought: string; action: string; words?: string; to?: string; quiet?: boolean; place?: string; item?: string; amount?: number; who?: string; with?: string; what?: string; minutes?: number;
  /** What they do now for the thought that was put into their head, and whether that is over. */ urge_step?: string; urge_done?: 'yes' | 'no';
  /** No child is to come of it. */ prevent?: boolean; /** One of the ways to bring up a child. */ how?: string; /** Small children who are taken along. */ along?: string[];
  feelings?: { who: string; change: number; reason: string }[]; plan?: string; mood?: string;
};

const one = (values: string[]) => ({ enum: [...new Set(values)] });
const whole = (lo: number, hi: number) => ({ type: 'integer', minimum: lo, maximum: hi });
export const minStay = (w: World) => ({ detailed: 5, normal: 20, fast: 60 })[w.rules.pace];
/** Minutes until somebody who was spoken to answers. This decides how fast the clock moves while people talk. */
const beat = (w: World) => ({ detailed: 1, normal: 2, fast: 20 })[w.rules.pace];
const count = (n: number, name: string) => (n > 1 ? `${n}× ${name}` : name);

export const others = (w: World, p: Person) => present(w, p.placeId).filter((o) => o.id !== p.id);
/** They know where these people are now. */
const meets = (p: Person, all: Person[], at: string) => { for (const o of all) (p.met ??= {})[o.id] = at; };
/** Where they last knew somebody to be. Whoever they do not see is not here any more. */
export const lastAt = (w: World, p: Person, o: Person) => (p.met?.[o.id] && p.met[o.id] !== p.placeId ? place(w, p.met[o.id]!) : undefined);
/** The next room on the way to a place. */
function toward(w: World, p: Person, to: Place): Place | undefined {
  const from = place(w, p.placeId)!, line = ways(w, from, p), first = new Map(line.map((o) => [o, o]));
  for (const x of line) { if (x === to) return first.get(x); for (const o of x.exits.map((id) => place(w, id))) if (o && o !== from && !first.has(o)) { first.set(o, first.get(x)!); line.push(o); } }
  return undefined;
}
const HOSTILE = /schlag|prügel|angreif|verletz|wehtun|stech|(?<!\p{L})(?:hurt|attack|beat|stab|hit)/iu, GUARDS = /schütz|rett|helf|hilf|protect|save|help|(?<!\p{L})(?:nicht|nie|kein\p{L}*|not|never|no)(?!\p{L})/iu;
/** Only people who are here can be attacked, and the form takes one of them even if the thought is about somebody else. Whoever is after somebody who is not here goes to look for them. */
function hunts(w: World, p: Person, m: Move): Move {
  const will = [urgeOf(w, p)?.text, p.goal].find((s) => s && (seriousIn(s).length || HOSTILE.test(s)) && !GUARDS.test(s)); if (!will) return m;
  const all = w.people.filter((o) => o !== p).map((o) => o.name), prey = namedIn(will, all), said = namedIn(`${m.urge_step ?? ''} ${m.thought}`, all), here = others(w, p).map((o) => o.name);
  if (prey.includes(m.who ?? '') || said.some((n) => here.includes(n))) return m;
  const o = w.people.find((x) => prey.includes(x.name) && said.includes(x.name)); if (!o) return m;
  const { who: _, with: __, would_kill: ___, ...rest } = m, at = lastAt(w, p, o), next = ways(w, place(w, p.placeId)!, p), to = aware(w, p)[o.id] === true || p.bound || lockedIn(p) ? undefined : (at && toward(w, p, at)) ?? next[Math.floor(random(w) * next.length)];
  return to ? { ...rest, action: 'go', place: to.name } : { ...rest, action: 'wait', minutes: minStay(w) };
}
/** Whoever can lend a hand here. */
const able = (w: World, p: Person) => others(w, p).filter((o) => !o.sleeping && !o.bound && !burden(w, o));
/** What this person calls somebody dead or alive. */
const called = (w: World, p: Person, x: Person) => (x.alive ? x.name : bodyName(w, x, p));
/** What everybody sees of a load, whoever they are. */
const plainly = (w: World, x: Person) => (x.alive ? x.name : texts(w.language).body_.plain[stageOf(w, x) === 'bones' ? 1 : 0]!);
/** The dead and the helpless that this person could lift, alone or with somebody who is here. */
const loads = (w: World, p: Person) => [...visibleDead(w, p.placeId, p), ...others(w, p).filter((o) => helpless(w, o))].filter((x) => !x.carriedBy?.includes(p.id) && liftable(w, x, [...holders(w, x), p, ...able(w, p)]));
/** Food and drink this person would not touch without a decision of their own. Nobody is ever driven to human flesh, known or not. */
const harmless = (p: Person) => (i: Item) => !human(i) && !spoiled(i) && !i.taint?.knows.includes(p.id);

/** The thought somebody was given, as long as it is still to be done. After a day it has faded. */
export const urgeOf = (w: World, p: Person) => (p.urge && w.t - p.urge.t < DAY ? p.urge : undefined);
/** Where a search makes sense: here and next door, but for some hours not where they have just found nothing. */
const REST = 240;
const searchable = (w: World, p: Person, next: Place[]) => [place(w, p.placeId), ...next].filter((o): o is Place => !!o && w.t - (p.searched?.[o.id] ?? -Infinity) >= REST);

export const canTalk = (w: World, p: Person) => others(w, p).length > 0 && (place(w, p.placeId)?.quietUntil ?? 0) <= w.t;

/**
 * Every move starts with its number: with bare verbs the model writes the one it has in mind, and where that is not
 * allowed the grammar bends it letter by letter into another (German "gehen" became "gewalt").
 */
const code = (t: Texts, id: MoveId) => `${String(MOVES.indexOf(id) + 1).padStart(2, '0')} ${t.moves[id][0]}`;
/** "04 give" in any language, or the bare id. */
export const moveId = (action: string): MoveId | undefined => (/^\d/.test(action) ? MOVES[Number.parseInt(action, 10) - 1] : MOVES.find((m) => m === action));
export const menu = (s: Schema) => [...new Set((s.anyOf as { properties: { action: { const: string } } }[]).map((o) => o.properties.action.const))].join(', ');
/** Keys only matter where there is a lock, love where two people could have it, and care where there are children. */
export function allMoves(t: Texts, w: World) {
  const all = living(w), kids = all.some((p) => !grown(p)), love = all.some((p) => all.some((o) => mayLove(w, p, o))), some: Partial<Record<MoveId, boolean>> = { ...Object.fromEntries([...ASKS, 'part'].map((id) => [id, love])), raise: kids, care: kids, adopt: kids, end: love || all.some((p) => p.pregnant), lock: w.places.some((o) => o.locked !== undefined) };
  return MOVES.filter((id) => some[id === 'unlock' ? 'lock' : id] !== false).map((id) => `${code(t, id)}: ${t.moves[id][1]}${id === 'go' && kids ? `. ${t.family.along}` : ''}`).join('\n');
}

export function legalMoves(w: World, p: Person, mute = false): Schema {
  const t = texts(w.language), here = place(w, p.placeId), label = (i: Item) => itemName(w, i, p);
  const near = others(w, p), awake = near.filter((o) => !o.sleeping);
  // Whoever is tied up cannot use their hands, except for what somebody put into them. Whoever carries a body has none free.
  const load = burden(w, p), free = !p.bound && !load;
  const own = load ? [] : itemsOf(w, p.id), seen = free ? visibleItems(w, p) : [];
  const lo = minStay(w), urge = urgeOf(w, p), most = (n: number) => (urge ? Math.max(lo, 15) : n); // A thought that will not let go of them leaves no time for long things.
  const talk = !mute && canTalk(w, p);
  // Left to itself the model never mentions a feeling. After something happened with somebody here, it has to.
  const lately = p.memories.slice(-8), moved = near.filter((o) => lately.some((m) => m.text.includes(o.name)));
  const options: [MoveId, Record<string, unknown>][] = [];
  if (talk && awake.length) options.push(['say', { to: one([...awake.map((o) => o.name), t.everyone]), quiet: { type: 'boolean' } }]);
  const next = here && !p.bound && !lockedIn(p) ? ways(w, here, p) : [], doors = doorsOf(w, p);
  const small = free && p.age >= 10 ? portable(w, p) : [];
  if (next.length && (!load || liftable(w, load, holders(w, load)))) options.push(['go', { place: one(next.map((o) => o.name)), ...(small.length && { along: { type: 'array', items: one(small.map((o) => o.name)), minItems: 0, maxItems: Math.min(3, small.length) } }) }]);
  const shut = doors.filter((o) => o.locked || (o === here && lockedIn(p))), unshut = doors.filter((o) => !o.locked);
  if (shut.length) options.push(['unlock', { place: one(shut.map((o) => o.name)) }]);
  if (unshut.length) options.push(['lock', { place: one(unshut.map((o) => o.name)) }]);
  if (seen.length) options.push(['take', { item: one(seen.map(label)), amount: whole(1, 20) }]);
  if (load) options.push(['drop', { item: one([called(w, p, load)]), amount: { const: 1 } }]);
  if (own.length && free) {
    if (near.length) options.push(['give', { item: one(own.map(label)), amount: whole(1, 20), to: one(near.map((o) => o.name)) }]);
    options.push(['drop', { item: one(own.map(label)), amount: whole(1, 20) }], ['hide', { item: one(own.map(label)), amount: whole(1, 20) }]);
  }
  const food = [...own, ...seen].filter((i) => i.kind === 'food'), drink = [...own, ...seen].filter((i) => i.kind === 'drink');
  if (food.length && p.needs.hunger > 12) options.push(['eat', { item: one(food.map(label)) }]);
  if (drink.length && p.needs.thirst > 8) options.push(['drink', { item: one(drink.map(label)) }]);
  if (p.needs.fatigue > 35) options.push(['sleep', { minutes: whole(30, p.needs.fatigue > 65 ? 540 : 150) }]);
  const unsearched = free ? searchable(w, p, next) : [];
  if (unsearched.length) options.push(['search', { place: one(unsearched.map((o) => o.name)), minutes: whole(lo, most(90)) }]);
  if (near.length && free) {
    // Children hit with their hands.
    const arms = p.age < 14 ? [] : own.filter((i) => i.kind === 'weapon' || i.kind === 'tool').map(label);
    options.push(['attack', { who: one(near.map((o) => o.name)), would_kill: p.age < 14 ? { const: 'no' } : { enum: ['no', 'yes'] }, with: { const: t.hands } }]);
    if (arms.length) options.push(['attack', { who: one(near.map((o) => o.name)), would_kill: { const: 'yes' }, with: one(arms) }]);
    const sleepers = near.filter((o) => o.sleeping && !helpless(w, o));
    if (sleepers.length) options.push(['wake', { who: one(sleepers.map((o) => o.name)) }]);
  }
  for (const kind of free ? ASKS : []) {
    const them = awake.filter((o) => mayAsk(w, kind, p, o)), split = kind === 'intimate' ? [them.filter((o) => !mayConceive(w, p, o)), them.filter((o) => mayConceive(w, p, o))] : [them];
    for (const [i, l] of split.entries()) if (l.length) options.push([kind, { who: one(l.map((o) => o.name)), ...(i && { prevent: { type: 'boolean' } }) }]);
  }
  const mate = awake.find((o) => o === partnerOf(w, p)); if (mate) options.push(['part', { who: one([mate.name]) }]);
  const young = free ? pupils(w, p) : [], babies = free && p.age >= 10 ? near.filter(infant) : [];
  if (young.length) options.push(['raise', { who: one(young.map((o) => o.name)), how: one(t.family.ways), what: text(200, 5) }]);
  const alone = free ? orphans(w, p) : []; if (alone.length) options.push(['adopt', { who: one(alone.map((o) => o.name)) }]);
  if (free && mayEnd(w, p)) options.push(['end', { sure: { enum: ['no', 'yes'] } }]);
  if (babies.length) options.push(['care', { who: one(babies.map((o) => o.name)), minutes: whole(lo, 120) }]);
  const heavy = free ? loads(w, p) : [];
  if (heavy.length) options.push(['carry', { who: one(heavy.map((x) => called(w, p, x))) }]);
  const medicine = free ? own.filter((i) => i.kind === 'medicine') : [];
  if (medicine.length) options.push(['treat', { who: one([p.name, ...near.map((o) => o.name)]), item: one(medicine.map(label)) }]);
  options.push(['act', { what: text(260, 8), minutes: whole(lo, most(240)) }], ['wait', { minutes: whole(lo, most(180)) }]);

  // The body has the last word: nobody dies of thirst with a bottle in their hand, and nobody stays awake for ever.
  const plain = { eat: food.filter(harmless(p)), drink: drink.filter(harmless(p)) };
  const must: MoveId | null = w.rules.needs && p.needs.thirst >= 85 && plain.drink.length ? 'drink' : w.rules.needs && p.needs.hunger >= 85 && plain.eat.length ? 'eat' : p.needs.fatigue >= 95 ? 'sleep' : null;
  if (must === 'eat' || must === 'drink') options.find((o) => o[0] === must)![1] = { item: one(plain[must].map(label)) };

  return { anyOf: options.filter((o) => !must || o[0] === must).map(([id, params]) => {
    // Settled first, or a quarrel ends with a knife whoever it is: the model follows the mood of a scene and forgets who it plays.
    // Everything stays open to everybody, but only somebody who has just said that they would hurt a person can attack one, and only somebody who would kill takes a knife to them.
    const properties: Record<string, unknown> = { ...(urge && { urge_done: urge.tried ? { enum: ['no', 'yes'] } : { const: 'no' }, urge_step: text(110, 2) }), ...(near.length && { ...(!urge && { limit: text(110, 2) }), would_hurt: id === 'attack' ? { const: 'yes' } : { enum: ['no', 'yes'] } }), thought: text(420, 10), action: { const: code(t, id) }, ...params };
    if (near.length && !mute) properties.words = speech(t.quotes, 400, id !== 'say');
    if (near.length) properties.feelings = { type: 'array', minItems: moved.length ? 1 : 0, maxItems: 2, items: { type: 'object', additionalProperties: false, required: ['who', 'change', 'reason'], properties: { who: one((moved.length ? moved : near).map((o) => o.name)), change: whole(-30, 30), reason: text(160, 3) } } };
    properties.mood = text(40, 3);
    properties.plan = text(220, 0);
    return { type: 'object', additionalProperties: false, required: Object.keys(properties), properties };
  }) };
}

const byName = (w: World, p: Person, name?: string) => others(w, p).find((o) => o.name === name);
/** Small children here who can be taken by the hand or carried. */
const portable = (w: World, p: Person) => others(w, p).filter((o) => o.age < 7 && !o.bound && !o.locked && (!o.carriedBy?.length));

/**
 * What the fixed limit for children leaves of a decision: a text that breaks it is gone, and an act that breaks it does not
 * happen. Whoever sets out to sleep with somebody in their own words asks them first, like everybody else.
 */
export function proper(w: World, p: Person, m: Move): Move {
  const close = familyOf(w, p), bad = (s?: string, act = false) => !!s && barred(w, p, s, close, act), out = { ...m }, wait = (): Move => { const { what: _, ...rest } = out; return { ...rest, action: 'wait', minutes: minStay(w) }; };
  for (const k of ['thought', 'words', 'plan', 'mood'] as const) if (bad(out[k])) out[k] = '';
  if (out.feelings) out.feelings = out.feelings.map((f) => (improperOfChild(f.reason) && (!grown(p) || !grown(byName(w, p, f.who) ?? p)) ? { ...f, reason: '' } : f));
  if (bad(out.what, true)) return wait();
  if (moveId(out.action) === 'attack') return hunts(w, p, out);
  if (moveId(out.action) === 'act' && LOVES.test(out.what ?? '')) {
    const near = others(w, p).filter(grown), named = near.find((o) => new Set(out.what!.split(/[^\p{L}\p{N}-]+/u)).has(o.name)), o = named ?? (near.length === 1 ? near[0] : undefined);
    if (o && !mayLove(w, p, o)) return wait();
    if (named && mayAsk(w, 'intimate', p, named)) return { ...out, action: 'intimate', who: named.name };
  }
  return out;
}

/** Tell everybody awake in the room, except the actor. A function tells each of them only what they can know. */
export function witness(w: World, p: Person, textForOthers: string | ((o: Person) => string), weight = 1, skip: string[] = []) {
  for (const o of others(w, p)) if (!o.sleeping && !skip.includes(o.id)) remember(o, w.t, typeof textForOthers === 'string' ? textForOthers : textForOthers(o), weight);
}

export type Outcome = { events: WorldEvent[]; minutes: number; free?: string; /** Somebody else has to agree to this. */ asks?: Question; /** Traps that this set off. */ traps?: Trap[] };
/** Traps on things that no longer lie where they were: used up, stolen, taken away. Those that `by` knew nothing of go off. */
export const loosened = (w: World, by: Person | null) => { const all = (w.traps ?? []).filter((t) => t.item && !w.items.some((i) => i.id === t.item && i.placeId === t.placeId)); if (all.length) w.traps = w.traps!.filter((t) => !all.includes(t)); return all.filter((t) => !by || !t.knows.includes(by.id)); };
/** Takes the traps out of the world that go off now. Whoever knows of one avoids it. */
const spring = (w: World, p: Person, hit: (t: Trap) => boolean) => { const all = (w.traps ?? []).filter((t) => t.at === undefined && !t.knows.includes(p.id) && hit(t)); if (all.length) w.traps = w.traps!.filter((t) => !all.includes(t)); return all; };

/** What waits for whoever comes into a place. */
export const entered = (w: World, p: Person) => spring(w, p, (t) => t.placeId === p.placeId && !t.item);

const DEATH = /(?<!\p{L})(?:tot|gestorben|umgebracht|getötet|ermordet|erschossen|erstochen|erschlagen|erwürgt|verblutet|ertrunken|erfroren|verhungert|verdurstet|umgekommen|leiche|lebt nicht mehr|dead|died|killed|murdered|strangled|bled to death|drowned|starved|fro(?:ze|zen) to death|corpse|body of|no longer alive)(?!\p{L})/iu;
const OPEN = /\?|(?<!\p{L})(?:wenn|falls|ob|vielleicht|wäre|nicht(?! mehr)|kein\p{L}*|if|whether|maybe|perhaps|were|not|no(?! longer))(?!\p{L})/iu;
/** Whose death somebody tells of. Only what they know themselves counts, a guess stays a guess. */
const tells = (w: World, p: Person, words: string) => words.split(/(?<=[.!?])\s+/).filter((s) => DEATH.test(s) && !OPEN.test(s)).flatMap((s) => { const said = new Set(s.split(/[^\p{L}\p{N}-]+/u)); return w.people.filter((x) => !x.alive && aware(w, p)[x.id] === true && (said.has(x.name) || said.has(x.name.split(' ')[0]!))); });

export function perform(w: World, p: Person, m: Move): Outcome {
  const { event: e, memory: mem, doing, with: using, cause, family: f } = texts(w.language);
  const id = moveId(m.action), events: WorldEvent[] = [];
  const log = (kind: WorldEvent['kind'], t: string, weight = 0, targetId: string | null = null, extra: Partial<WorldEvent> = {}) =>
    events.push({ t: w.t, kind, placeId: p.placeId, actorId: p.id, targetId, text: t, weight, ...extra });
  const lo = minStay(w), brief = Math.ceil(lo / 2); // Small things take a moment, but nobody decides anew every minute.
  const here = place(w, p.placeId), hereName = here?.name ?? '';
  p.sleeping = false;
  if (m.mood) p.mood = m.mood;
  if (m.plan) p.plan = m.plan;
  if (p.urge) { if (m.urge_done === 'yes' || !urgeOf(w, p)) delete p.urge; else p.urge.tried = true; }
  // Whoever reads their own words again and again goes on saying them. What they have thought or said in the last two hours is no news to anybody.
  const before = (head: string) => p.memories.filter((x) => w.t - x.t <= 120 && x.text.startsWith(head)).map((x) => x.text.slice(head.length)).slice(-5), same = !!m.thought && before(mem.thought('')).some((x) => echoes(x, m.thought));
  if (m.thought && !same) { log('thought', m.thought); remember(p, w.t, mem.thought(m.thought), 0.4); }

  // Stage directions in brackets and stray quotation marks are not speech.
  const words = m.words?.replace(/\([^)]*\)|\*[^*]*\*/g, '').replace(/^[\s„“”"»«]+|[\s„“”"»«]+$/g, '').trim();
  const to = byName(w, p, id === 'say' || id === 'give' ? m.to : m.who), stale = !!words && [null, ...(to ? [to.name] : [])].some((n) => before(mem.said(n, '\0').split('\0')[0]!).some((x) => echoes(x, words)));
  if (stale || (same && (id === 'wait' || id === 'search' || id === 'act'))) p.rut = Math.min((p.rut ?? 0) + 1, 6); else delete p.rut;
  if (words && !stale && others(w, p).length && (id === 'say' || words.length > 1)) {
    const quiet = id === 'say' && !!m.quiet && !!to;
    log('speech', words, 0, to?.id ?? null, quiet ? { quiet: true } : {});
    remember(p, w.t, mem.said(to?.name ?? null, words), 0.8);
    const news = tells(w, p, words);
    for (const o of others(w, p)) {
      if (o.sleeping) continue;
      if (quiet && o !== to) { remember(o, w.t, mem.whisperSeen(p.name, to.name), 1); continue; }
      remember(o, w.t, quiet ? mem.whisperHeard(p.name, words) : !to ? mem.saidAloud(p.name, words) : o === to ? mem.saidToYou(p.name, words) : mem.saidTo(p.name, to.name, words), o === to ? 1.4 : 0.9);
      for (const x of news) learn(w, o, x);
      if (o === to) o.nextAt = Math.min(o.nextAt, w.t + beat(w));
    }
    if (!to) { // Said to the room: whoever cares most answers.
      const ready = others(w, p).filter((o) => !o.sleeping).sort((a, b) => Math.abs(b.relations[p.id]?.value ?? 0) + b.needs.stress - Math.abs(a.relations[p.id]?.value ?? 0) - a.needs.stress);
      for (const [i, o] of ready.slice(0, 2).entries()) o.nextAt = Math.min(o.nextAt, w.t + beat(w) + i);
    }
    if (here) {
      here.talk++;
      const cap = { detailed: 36, normal: 14, fast: 6 }[w.rules.pace];
      if (here.talk >= cap) { here.talk = 0; here.quietUntil = w.t + { detailed: 15, normal: 60, fast: 150 }[w.rules.pace]; }
    }
  }

  for (const x of m.feelings ?? []) {
    const o = byName(w, p, x.who);
    if (o && x.change) { const r = relate(w, p, o, x.change, x.reason); if (r) events.push(r); }
  }

  const known = (i: Item) => itemName(w, i, p);
  // Of several things that look the same to somebody, chance decides which one they get.
  const find = (list: Item[]) => { const same = list.filter((i) => known(i) === m.item); if (same.length < 2) return same[0]; let n = random(w) * same.reduce((a, i) => a + i.qty, 0); return same.find((i) => (n -= i.qty) < 0) ?? same[0]; };
  const missing = () => { remember(p, w.t, mem.gone(m.item ?? ''), 1.5); log('action', e.gone(p.name, m.item ?? '')); return { events, minutes: 1 }; };

  /** Everybody on both sides of a door hears the key. */
  const turnKey = (o: Place, locks: boolean) => {
    setDoor(w, o, locks ? 'locked' : 'open'); log('action', (locks ? e.locks : e.unlocks)(p.name, o.name), 1);
    witness(w, p, (locks ? mem.locked : mem.unlocked)(p.name, o.name), 2); remember(p, w.t, (locks ? mem.youLocked : mem.youUnlocked)(o.name), 1.5);
    if (o !== here) for (const x of present(w, o.id)) if (!x.sleeping) { remember(x, w.t, (locks ? mem.lockedOutside : mem.unlockedOutside)(o.name), 3); x.nextAt = Math.min(x.nextAt, w.t + 2); }
  };

  switch (id) {
    case 'unlock': case 'lock': {
      const o = doorsOf(w, p).find((x) => x.name === m.place); if (!o) return { events, minutes: 1 };
      turnKey(o, id === 'lock'); p.doing = (id === 'lock' ? doing.locking : doing.unlocking)(o.name); return { events, minutes: brief };
    }
    case 'say': if (stale) { p.doing = doing.watching; return { events, minutes: lo * (1 + p.rut!) }; } return { events, minutes: brief };
    case 'go': {
      const to = w.places.find((x) => x.name === m.place && here?.exits.includes(x.id));
      if (!to) return { events, minutes: 1 };
      // Somebody may have locked the door in the meantime. Whoever has the key opens it on the way.
      if (!ways(w, here!, p).includes(to)) { log('action', e.findsLocked(p.name, to.name)); remember(p, w.t, mem.foundLocked(to.name), 2); return { events, minutes: brief }; }
      for (const o of [here!, to]) if (o.locked) turnKey(o, false);
      const load = burden(w, p), team = load ? holders(w, load) : [p], what = load && called(w, p, load), along = load ? [] : portable(w, p).filter((o) => m.along?.includes(o.name)), skip = [...team, ...(load ? [load] : [])].map((x) => x.id);
      if (load && !liftable(w, load, team)) return { events, minutes: 1 };
      witness(w, p, (o) => (load ? mem.carriedOff(p.name, called(w, o, load), to.name) : mem.left(p.name, to.name)), load ? 3 : 0.5, skip);
      log('move', load ? e.carriesOff(p.name, called(w, p, load), hereName, to.name) : e.goes(p.name, hereName, to.name), load ? 2 : 0, load?.id ?? null);
      const left = others(w, p); meets(p, left, p.placeId); for (const o of left) if (!o.sleeping) meets(o, [p], to.id);
      travel(w, p, to); p.doing = load ? doing.carrying(plainly(w, load)) : doing.arriving(to.name);
      for (const c of along) { travel(w, c, to); log('move', f.takes(p.name, c.name, to.name), 0, c.id); if (!c.sleeping) remember(c, w.t, f.tookYou(p.name, to.name), 1); if (!infant(c)) { c.doing = doing.arriving(to.name); c.nextAt = Math.min(c.nextAt, w.t + beat(w) + 1); } }
      if (load) for (const x of team) { remember(x, w.t, mem.youCarried(what!, to.name), 3); x.needs.fatigue = clamp(x.needs.fatigue + 12 / team.length, 0, 100); }
      witness(w, p, (o) => (load ? mem.carriedIn(p.name, called(w, o, load), to.name) : mem.cameIn(p.name, to.name)), load ? 4 : 0.5, skip);
      if (load?.alive && !load.sleeping) remember(load, w.t, mem.liftsYou(p.name), 3);
      const there = others(w, p); meets(p, there, to.id); for (const o of there) if (!o.sleeping) meets(o, [p], to.id);
      // Whoever does not remember that they went to somebody sets out for them again.
      if (!load) remember(p, w.t, mem.youCame(to.name, there.filter((o) => !along.includes(o)).map((o) => o.name)), 1);
      const traps = [...team, ...(load?.alive ? [load] : [])].flatMap((x) => entered(w, x));
      const curious = others(w, p).filter((o) => !o.sleeping)[0];
      if (curious && to.quietUntil <= w.t) curious.nextAt = Math.min(curious.nextAt, w.t + 2 * beat(w));
      return { events, minutes: load ? brief * 3 : brief, traps };
    }
    case 'take': {
      const i = find(visibleItems(w, p)); if (!i) return missing();
      const mine = known(i), traps = spring(w, p, (x) => x.item === i.id);
      if (!traps.length && w.traps) w.traps = w.traps.filter((x) => x.item !== i.id);
      const n = transfer(w, i, m.amount ?? 1, { ownerId: p.id }), what = count(n, i.name);
      log('item', e.takes(p.name, what), i.kind === 'weapon' ? 1 : 0);
      remember(p, w.t, mem.youTook(count(n, mine)), 1);
      witness(w, p, (o) => mem.took(p.name, count(n, itemName(w, i, o))), n > 2 || i.kind === 'weapon' ? 2 : 1);
      p.doing = doing.took(i.name); return { events, minutes: brief, traps };
    }
    case 'give': {
      const i = find(itemsOf(w, p.id)), o = byName(w, p, m.to); if (!i || !o) return missing();
      const names = [i.name, known(i), itemName(w, i, o)], n = transfer(w, i, m.amount ?? 1, { ownerId: o.id }), [what, mine, theirs] = names.map((x) => count(n, x)) as [string, string, string];
      log('item', e.gives(p.name, o.name, what), 1, o.id);
      if (!o.sleeping) remember(o, w.t, mem.gaveYou(p.name, theirs), 2);
      remember(p, w.t, mem.youGave(o.name, mine), 1.2);
      witness(w, p, (x) => mem.gave(p.name, o.name, count(n, itemName(w, i, x))), 1, [o.id]);
      if (!o.sleeping) o.nextAt = Math.min(o.nextAt, w.t + beat(w));
      p.doing = doing.giving(o.name); return { events, minutes: brief };
    }
    case 'carry': {
      const x = loads(w, p).find((o) => called(w, p, o) === m.who); if (!x) return { events, minutes: 1 };
      const what = called(w, p, x), helps = !!x.carriedBy?.length;
      lift(w, p, x);
      log('action', (helps ? e.helpsLift : e.lifts)(p.name, what), 2, x.id);
      remember(p, w.t, mem.youLift(what), 3);
      if (x.alive && !x.sleeping) { remember(x, w.t, mem.liftsYou(p.name), 4); x.nextAt = Math.min(x.nextAt, w.t + 1); }
      witness(w, p, (o) => mem.lifts(p.name, called(w, o, x)), 3, [x.id]);
      p.needs.stress = clamp(p.needs.stress + (x.alive ? 0 : (8 + 25 * close(p, x.id)) * nerve(p)), 0, 100);
      // Too heavy for one: somebody who is here notices.
      if (!liftable(w, x, holders(w, x))) for (const o of able(w, p).slice(0, 2)) o.nextAt = Math.min(o.nextAt, w.t + 1);
      p.doing = doing.carrying(plainly(w, x)); return { events, minutes: brief };
    }
    case 'drop': case 'hide': {
      const load = burden(w, p);
      if (load) {
        const what = called(w, p, load);
        letGo(w, p); log('action', e.putsDown(p.name, what), 1, load.id); remember(p, w.t, mem.youLetGo(what), 1);
        p.doing = doing.dropping; return { events, minutes: 1 };
      }
      const i = find(itemsOf(w, p.id)); if (!i) return missing();
      const hide = id === 'hide', watchers = others(w, p).filter((o) => !o.sleeping);
      const mine = known(i), n = transfer(w, i, m.amount ?? 1, { placeId: p.placeId, ...(hide && { hiddenBy: p.id }) }), what = count(n, i.name);
      log('item', hide ? e.hides(p.name, what, hereName) : e.drops(p.name, what), hide ? 1 : 0);
      remember(p, w.t, hide ? mem.youHid(count(n, mine), hereName) : mem.youDropped(count(n, mine), hereName), hide ? 3 : 1);
      if (!hide) witness(w, p, mem.dropped(p.name, what), 0.8);
      else for (const o of watchers) if (random(w) < 0.4) remember(o, w.t, mem.sawHiding(p.name, i.name, hereName), 3);
      p.doing = hide ? doing.hiding : doing.dropping; return { events, minutes: brief };
    }
    case 'eat': case 'drink': {
      const eat = id === 'eat', all = [...itemsOf(w, p.id), ...visibleItems(w, p)].filter((x) => x.kind === (eat ? 'food' : 'drink'));
      // Whoever the body forces takes what they would touch, even if something else goes by the same name.
      const i = ((eat ? p.needs.hunger : p.needs.thirst) >= 85 ? find(all.filter(harmless(p))) : undefined) ?? find(all); if (!i) return missing();
      if (eat) p.needs.hunger = clamp(p.needs.hunger - 45, 0, 100); else p.needs.thirst = clamp(p.needs.thirst - 55, 0, 100);
      const mine = known(i), from = human(i) ? w.people.find((x) => x.id === i.from) : undefined, knows = !!from && !!i.knows?.includes(p.id);
      useUp(w, i);
      if (i.taint) sicken(w, p, i.taint.harm, i.taint.harm >= 90 ? 4 : 12, 30);
      if (spoiled(i)) sicken(w, p, 35, 24, 120); else if (from && (i.state ?? 'raw') === 'raw' && random(w) < 0.3) sicken(w, p, 15, 24, 180);
      // The chronicle knows where it comes from. Whoever eats it only does if they can.
      log('item', (eat ? e.eats : e.drinks)(p.name, from ? `${i.name} (${texts(w.language).items.from(from.name)})` : i.name), from ? 2 : 0);
      witness(w, p, (o) => (eat ? mem.ate : mem.drank)(p.name, itemName(w, i, o)), 0.9); remember(p, w.t, (eat ? mem.youAte : mem.youDrank)(mine), knows ? 4 : 0.6);
      if (knows) p.needs.stress = clamp(p.needs.stress + 30 * nerve(p), 0, 100); else if (from && random(w) < 0.35) remember(p, w.t, mem.oddTaste, 2.5);
      p.doing = eat ? doing.eating : doing.drinking; return { events, minutes: eat ? Math.max(lo, 10) : brief };
    }
    case 'sleep': {
      letGo(w, p); p.sleeping = true; p.doing = doing.sleeping; log('sleep', e.sleeps(p.name, hereName));
      witness(w, p, mem.wentToSleep(p.name), 0.6);
      return { events, minutes: clamp(m.minutes ?? 60, 30, 540) };
    }
    case 'wake': {
      const o = byName(w, p, m.who); if (!o) return { events, minutes: 1 };
      if (!rouse(w, o)) return { events, minutes: 1 };
      o.nextAt = w.t + 1; o.doing = doing.justWoke; remember(o, w.t, mem.wokeYou(p.name), 1.5);
      log('action', e.wakes(p.name, o.name), 0, o.id); return { events, minutes: brief };
    }
    case 'search': {
      // Whoever says that they look next door goes there, even if the form still says here.
      const beside = here && !p.bound && !lockedIn(p) ? ways(w, here, p).map((o) => o.name) : [], where = m.place && m.place !== hereName ? m.place : headsFor(`${m.thought} ${words ?? ''}`, beside);
      if (where) {
        const went = perform(w, p, { thought: '', action: 'go', place: where }); events.push(...went.events); if (place(w, p.placeId) === here) return { ...went, events };
        const then = perform(w, p, { thought: '', action: 'search', place: where, minutes: m.minutes }); return { ...then, events: [...events, ...then.events], traps: [...went.traps ?? [], ...then.traps ?? []] };
      }
      const min = clamp(m.minutes ?? lo, lo, 90);
      const found = w.items.filter((i) => i.placeId === p.placeId && i.hiddenBy && i.hiddenBy !== p.id && i.qty > 0).filter(() => random(w) < 0.25 + min / 120);
      for (const i of found) i.hiddenBy = null;
      if (!found.length) (p.searched ??= {})[p.placeId] = w.t;
      const list = found.map((i) => count(i.qty, i.name)).join(', ');
      log('action', found.length ? e.finds(p.name, hereName, list) : e.findsNothing(p.name, hereName), found.length ? 2 : 0);
      remember(p, w.t, found.length ? mem.youFound(hereName, list) : mem.youFoundNothing(hereName), found.length ? 3.5 : 1);
      witness(w, p, found.length ? mem.found(p.name, hereName, list) : mem.searches(p.name, hereName), found.length ? 3 : 0.7);
      // Whoever searches also comes across the dead that somebody hid, and now and then on a grave.
      for (const x of deadAt(w, p.placeId)) { const b = bodyOf(w, x); if ((b.lies === 'hidden' && random(w) < 0.4 + min / 90) || (b.lies === 'buried' && !b.knows.includes(p.id) && random(w) < min / 400)) doTo(w, x, 'found', p, []); }
      for (const x of w.traps ?? []) if (x.placeId === p.placeId && !x.knows.includes(p.id) && random(w) < min / 100) { x.knows.push(p.id); log('action', e.findsTrap(p.name, x.what), 2); remember(p, w.t, mem.youFoundTrap(x.what), 5); }
      p.doing = doing.searching(hereName); return { events, minutes: min };
    }
    case 'attack': {
      const o = byName(w, p, m.who); if (!o) return { events, minutes: 1 };
      // Whoever means to kill does not leave the weapon they carry in their pocket.
      const tool = itemsOf(w, p.id).find((i) => known(i) === m.with) ?? (m.would_kill === 'yes' ? itemsOf(w, p.id).find((i) => i.kind === 'weapon') : undefined), weak = o.sleeping || helpless(w, o);
      const strength = (x: Person) => (0.4 + x.health / 160 - x.needs.fatigue / 400) * might(x);
      const hit = weak || random(w) < clamp(0.45 + strength(p) * 0.5 - strength(o) * 0.3, 0.15, 0.95);
      const damage = Math.round((tool?.kind === 'weapon' ? 28 : tool ? 18 : 8) * (0.5 + random(w)) * (weak ? 1.6 : 1) * might(p));
      const how = using(tool?.name ?? null);
      const awake = rouse(w, o); o.needs.stress = 100; p.needs.stress = clamp(p.needs.stress + 25, 0, 100);
      log('fight', hit ? e.hits(p.name, o.name, how, damage) : e.misses(p.name, o.name, how), 3, o.id);
      if (awake) remember(o, w.t, mem.attackedYou(p.name, how, hit), 5);
      remember(p, w.t, mem.youAttacked(o.name, how, hit), 4);
      witness(w, p, mem.attacked(p.name, o.name, how), 4, [o.id]);
      const r = awake ? relate(w, o, p, -35, mem.attackNote(how)) : null; if (r) events.push(r);
      if (hit) events.push(...hurt(w, o, damage, cause.killedBy(p.name, how)));
      if (o.alive && awake) o.nextAt = Math.min(o.nextAt, w.t + 1);
      // The two who care most step in first, the rest looks on for a moment.
      const care = (x: Person) => Math.abs(x.relations[o.id]?.value ?? 0) + Math.abs(x.relations[p.id]?.value ?? 0);
      others(w, p).filter((x) => x !== o && !x.sleeping).sort((a, b) => care(b) - care(a)).forEach((x, i) => { x.nextAt = Math.min(x.nextAt, w.t + (i < 2 ? 2 : brief)); });
      if (here) here.quietUntil = 0;
      p.doing = doing.fighting(o.name); return { events, minutes: brief };
    }
    case 'treat': {
      const i = find(itemsOf(w, p.id)), o = m.who === p.name ? p : byName(w, p, m.who); if (!i || !o) return missing();
      useUp(w, i); soothe(o, 0.35); o.health = clamp(o.health + 25, 0, 100);
      log('action', o === p ? e.treatsSelf(p.name, i.name) : e.treats(p.name, o.name, i.name), 1, o.id);
      if (o !== p && !o.sleeping) { remember(o, w.t, mem.treatedYou(p.name, i.name), 3); const r = relate(w, o, p, 15, mem.treatNote); if (r) events.push(r); }
      witness(w, p, mem.treated(p.name, o === p ? null : o.name, i.name), 1, [o.id]);
      p.doing = doing.treating; return { events, minutes: Math.max(lo, 10) };
    }
    case 'court': case 'propose': case 'marry': case 'intimate': {
      const o = byName(w, p, m.who); if (!o || !mayAsk(w, id, p, o)) return { events, minutes: 1 };
      if (id !== 'intimate') { log('action', f.asks[id](p.name, o.name), 1, o.id); remember(p, w.t, f.youAsked[id](o.name), 3); remember(o, w.t, f.asksYou[id](p.name), 3); witness(w, p, f.asks[id](p.name, o.name), 2, [o.id]); }
      p.doing = f.woos(o.name); return { events, minutes: brief, asks: { kind: id, by: p.id, to: o.id, ...(m.prevent && { prevent: true }) } };
    }
    case 'part': { const o = byName(w, p, m.who); if (!o || partnerOf(w, p) !== o) return { events, minutes: 1 }; events.push(...leave(w, p, o)); p.doing = doing.watching; return { events, minutes: brief }; }
    case 'raise': {
      const o = pupils(w, p).find((x) => x.name === m.who), i = f.ways.indexOf(m.how ?? ''); if (!o || i < 0 || !m.what) return { events, minutes: 1 };
      const [, warms, strains] = WAYS[i]!, n = Math.max(lo, 15);
      log('action', f.raises[i]!(p.name, o.name, m.what), 1, o.id); remember(o, w.t, f.raisedYou[i]!(p.name, m.what), 2.5); remember(p, w.t, f.raises[i]!(p.name, o.name, m.what), 1.2); witness(w, p, f.raises[i]!(p.name, o.name, m.what), 0.8, [o.id]);
      relate(w, o, p, warms, ''); relate(w, p, o, 2, ''); o.needs.stress = clamp(o.needs.stress + strains, 0, 100); o.nextAt = Math.min(o.nextAt, w.t + n);
      p.doing = f.raising(o.name); return { events, minutes: n };
    }
    case 'care': {
      const o = others(w, p).find((x) => infant(x) && x.name === m.who); if (!o) return { events, minutes: 1 };
      log('action', f.cares(p.name, o.name), 0, o.id); remember(p, w.t, f.cares(p.name, o.name), 0.8); witness(w, p, f.cares(p.name, o.name), 0.5, [o.id]);
      relate(w, o, p, 4, ''); relate(w, p, o, 3, ''); o.needs.stress = 0; p.needs.stress = clamp(p.needs.stress - 6, 0, 100);
      p.doing = f.raising(o.name); return { events, minutes: clamp(m.minutes ?? lo, lo, 120) };
    }
    case 'adopt': { const o = orphans(w, p).find((x) => x.name === m.who); if (!o) return { events, minutes: 1 }; events.push(...adopt(w, p, o)); p.doing = f.raising(o.name); return { events, minutes: brief }; }
    case 'end': if (m.sure !== 'yes') { p.doing = doing.watching; return { events, minutes: lo }; } events.push(...endPregnancy(w, p)); p.doing = doing.resting; return { events, minutes: 120 };
    case 'act': p.doing = m.what ?? ''; return { events, minutes: clamp(m.minutes ?? lo, lo, 240), free: m.what };
    default: p.doing = doing.watching; return { events, minutes: clamp(m.minutes ?? lo, lo, 180) };
  }
}
