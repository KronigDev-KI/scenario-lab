/** The world and its hard rules. No model calls here: everything in this file is deterministic. */

import { type Ail, ailing, type AilId, weary } from './ails.ts';
import { aware, type Body, close, dread, letGo, nerve, type Part, rot, rouse } from './body.ts';
import type { Gender } from './cast.ts';
import { ageing, carrying, infant, tended } from './family.ts';
import { type Language, texts } from './i18n/index.ts';
import type { Setting } from './map.ts';

export const PROPS = ['bed', 'table', 'chair', 'shelf', 'wardrobe', 'crate', 'barrel', 'lamp', 'stove', 'sink', 'toilet', 'sofa', 'campfire', 'tree', 'bush', 'rock', 'well', 'fence', 'boat', 'tent', 'machine', 'computer', 'door', 'altar', 'bar', 'car', 'plant', 'rug', 'palm', 'reeds', 'cave', 'wreck', 'debris', 'fireplace', 'window', 'bench', 'pool', 'statue', 'grave', 'stairs', 'pier', 'bathtub'] as const;
/** What the model may choose from. A steel door only stands where a description speaks of one. */
export const FURNITURE = PROPS.filter((p) => p !== 'door');
export const GROUNDS = ['concrete', 'wood', 'tiles', 'metal', 'carpet', 'grass', 'sand', 'earth', 'water', 'snow', 'stone'] as const;
export const ITEM_KINDS = ['food', 'drink', 'medicine', 'weapon', 'tool', 'other'] as const;
/** Everything a person can do. The order gives each move its number in the prompt. */
export const MOVES = ['say', 'go', 'take', 'give', 'drop', 'hide', 'eat', 'drink', 'sleep', 'search', 'attack', 'wake', 'treat', 'act', 'wait', 'carry', 'unlock', 'lock', 'court', 'propose', 'marry', 'intimate', 'part', 'raise', 'care', 'end', 'adopt'] as const;
export type MoveId = (typeof MOVES)[number];
export const PACES = ['detailed', 'normal', 'fast'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export type Needs = { hunger: number; thirst: number; fatigue: number; stress: number };
/** `turn` groups what was noticed between two decisions. */
export type Memory = { t: number; text: string; weight: number; turn?: number };
export type Relation = { value: number; note: string };
export const BONDS = ['couple', 'engaged', 'married'] as const;
export type Bond = (typeof BONDS)[number];
export type Person = {
  id: string; name: string; age: number; role: string; character: string; goal: string; secret: string; voice: string;
  color: number; placeId: string; needs: Needs; health: number; alive: boolean; diedAt?: number; cause?: string; /** How it happened, in the words of the act. Only for the game master, so that an examination finds what is true. */ how?: string;
  sleeping: boolean; nextAt: number; doing: string; mood: string; plan: string; self: string;
  memories: Memory[]; relations: Record<string, Relation>; reflectedAt: number;
  /** Start of the recent part of the prompt. It moves in jumps, so the text in between only grows. */
  logFrom: number; turn: number;
  /* Everything below came with 0.3 and is missing in older worlds. */
  /** What comes easily to this person, what takes pressure, and what they would never do. */
  limits?: string;
  /** Tied up. Locked into a place. Unconscious until a moment. */
  bound?: boolean; locked?: string; out?: number;
  /** Poison, illness and open wounds: health lost per hour, from one moment to another. A wound names its cause. */
  ill?: { from: number; until: number; harm: number; cause?: string }[];
  /** Whom this person knows to be dead: false for remains they could not recognise. When they last saw each of the others. */
  knows?: Record<string, boolean>; seen?: Record<string, number>; /** In which place they last knew somebody to be. */ met?: Record<string, string>;
  /** The dead and the helpless can be carried. */
  carriedBy?: string[]; body?: Body;
  /** A thought the user has put into their head. It comes before everything else until it is done. `tried`: they have acted on it at least once. */
  urge?: { text: string; t: number; tried?: true };
  /** When somebody last searched a place and found nothing, and how often in a row they wanted to say or think the same again. */
  searched?: Record<string, number>; rut?: number;
  /* Everything below came with 0.6 and is missing in older worlds. */
  gender?: Gender;
  /** The moment they were born, negative for everybody who was there before the world. Their age follows from it. */
  born?: number;
  /** Who counts as their parents, who fathered them if that is somebody else, and who else brought them up. */
  parents?: string[]; father?: string; raisedBy?: string[];
  /** Whoever was already grown up around them when they were a child. Between them there is never any romance. */
  elders?: string[];
  /** Kept when the other one dies. `child`: whether they want one. */
  partner?: { id: string; as: Bond; since: number; child?: boolean };
  pregnant?: { by: string; since: number; due: number; /** She has noticed. */ known?: true; twins?: true; /** It comes from violence. */ forced?: true };
  /** Whether they cannot have children. Left out, chance has settled it and nobody knows. */
  sterile?: boolean;
  /** Everyday illness, and when somebody last had what. */
  ails?: Ail[]; had?: Partial<Record<AilId, number>>;
  /** When they were last close to somebody, and when somebody last turned them down. */
  closeAt?: number; refused?: Record<string, number>;
  /** The age at which what they live through last shaped who they are. */
  shaped?: number;
};
export type Place = {
  id: string; name: string; description: string; indoor: boolean; ground: (typeof GROUNDS)[number];
  x: number; y: number; w: number; h: number; props: string[]; exits: string[]; facts: string[]; talk: number; quietUntil: number;
  /** Whether its door is locked right now. Missing where there is no lock. */
  locked?: boolean;
  /** When it came into a living world. Those who have not heard of it do not know it. */
  since?: number;
};
export type Item = {
  id: string; name: string; kind: ItemKind; qty: number; placeId: string | null; ownerId: string | null; hiddenBy: string | null;
  /** Whose body it comes from, and which part of it. `age` counts hours at room temperature. */
  from?: string; part?: Part; state?: 'raw' | 'cooked' | 'smoked' | 'dried'; age?: number;
  /** Poison: it works when somebody eats or drinks this. `knows`: who knows of the poison or of where it comes from. */
  taint?: { harm: number; by: string | null; /** Who knows that it is poisoned. */ knows: string[] }; /** Who knows whose body it comes from. */ knows?: string[];
  /** A key: the place it belongs to. */
  opens?: string;
};
/** Something prepared that goes off later: at a moment, or when somebody enters a place or takes a thing. */
export type Trap = { id: string; what: string; placeId: string; by: string | null; knows: string[]; at?: number; item?: string; /** What it is made of. */ made?: { name: string; kind: ItemKind }; /** A fire that is still burning. */ fire?: true };
export type Rules = {
  needs: boolean; death: boolean; director: 0 | 1 | 2; pace: (typeof PACES)[number]; hungerFactor: number; endDay: number | null;
  /** Illness comes by itself. On where nothing is said. */
  illness?: boolean;
};
export type World = {
  language: Language; t: number; startMinute: number; seed: number; premise: string; tone: string; rules: Rules; setting?: Setting;
  people: Person[]; places: Place[]; items: Item[]; nextId: number; lastDirectorAt: number; lastChapterAt: number;
  traps?: Trap[];
};

export type EventKind = 'speech' | 'thought' | 'move' | 'action' | 'item' | 'fight' | 'death' | 'sleep' | 'world' | 'god' | 'relation' | 'system';
export type WorldEvent = {
  t: number; kind: EventKind; placeId: string | null; actorId: string | null; targetId: string | null; text: string;
  /** 0 to 3: how much it matters for the chronicle. */
  weight: number; quiet?: boolean; delta?: number;
};

export const DAY = 1440;
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const dayOf = (w: Pick<World, 'startMinute'>, t: number) => Math.floor((w.startMinute + t) / DAY) + 1;
export const clockOf = (w: Pick<World, 'startMinute'>, t: number) => {
  const m = Math.floor(w.startMinute + t) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

export function random(w: World): number {
  w.seed = (w.seed + 0x6d2b79f5) | 0;
  let x = Math.imul(w.seed ^ (w.seed >>> 15), 1 | w.seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}
export const newId = (w: World, prefix: string) => `${prefix}${w.nextId++}`;

export const person = (w: World, id: string | null) => w.people.find((p) => p.id === id);
export const place = (w: World, id: string | null) => w.places.find((p) => p.id === id);
export const living = (w: World) => w.people.filter((p) => p.alive);
export const present = (w: World, placeId: string) => w.people.filter((p) => p.alive && p.placeId === placeId);
export const itemsOf = (w: World, personId: string) => w.items.filter((i) => i.ownerId === personId && i.qty > 0);
/** Things in a place that this person can see: open ones, and those they hid themselves. */
export const visibleItems = (w: World, p: Person) => w.items.filter((i) => i.placeId === p.placeId && i.qty > 0 && (!i.hiddenBy || i.hiddenBy === p.id));

export function remember(p: Person, t: number, text: string, weight = 1) {
  if (infant(p)) return; // Nobody remembers their first years.
  p.memories.push({ t, text, weight, turn: p.turn ?? 0 });
  if (p.memories.length > 110) {
    const recent = p.memories.slice(-50);
    const older = p.memories.slice(0, -50).sort((a, b) => b.weight - a.weight || b.t - a.t).slice(0, 45).sort((a, b) => a.t - b.t);
    p.memories = [...older, ...recent];
  }
}

export function relate(w: World, from: Person, to: Person, delta: number, note: string): WorldEvent | null {
  const r = (from.relations[to.id] ??= { value: 0, note: '' });
  const before = r.value;
  r.value = clamp(r.value + clamp(delta, -40, 40), -100, 100);
  if (note) r.note = note;
  if (Math.abs(delta) < 12) return null;
  return { t: w.t, kind: 'relation', placeId: from.placeId, actorId: from.id, targetId: to.id, text: note, delta: r.value - before, weight: Math.abs(delta) >= 20 ? 2 : 1 };
}

/** `look` is what others see of the cause. A poison does not show its name. */
export function hurt(w: World, p: Person, points: number, cause: string, look = cause): WorldEvent[] {
  if (!p.alive || points <= 0) return [];
  p.health = clamp(p.health - points, w.rules.death ? 0 : 5, 100);
  if (p.health > 0) return [];
  for (const o of w.people) aware(w, o);
  letGo(w, p); delete p.bound; delete p.locked; delete p.out; delete p.ill; delete p.ails; delete p.body;
  p.alive = false; p.sleeping = false; p.diedAt = w.t; p.cause = cause; delete p.how; delete p.pregnant; p.doing = texts(w.language).doing.dead; p.nextAt = Number.MAX_SAFE_INTEGER;
  for (const i of itemsOf(w, p.id)) { i.ownerId = null; i.placeId = p.placeId; }
  const where = place(w, p.placeId)?.name ?? '';
  for (const o of present(w, p.placeId)) if (!o.sleeping) { aware(w, o)[p.id] = true; remember(o, w.t, texts(w.language).memory.died(p.name, look), 5); o.needs.stress = clamp(o.needs.stress + (30 + 40 * close(o, p.id)) * nerve(o), 0, 100); }
  return [{ t: w.t, kind: 'death', placeId: p.placeId, actorId: p.id, targetId: null, text: texts(w.language).event.dies(p.name, cause, where), weight: 3 }];
}

/** Somebody new, as they come into a world. */
export function addPerson(w: World, p: Pick<Person, 'name' | 'age' | 'role' | 'character' | 'goal' | 'secret' | 'voice' | 'placeId' | 'doing' | 'mood'> & Partial<Person>): Person {
  const id = newId(w, 'p'), day = [...id + p.name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 11) % 365;
  const o: Person = { id, color: w.people.length, needs: { hunger: 25, thirst: 25, fatigue: 15, stress: 30 }, health: 100, alive: true, sleeping: false, nextAt: w.t + 1, plan: '', self: '', memories: [], relations: {}, reflectedAt: w.t, logFrom: 0, turn: 0, knows: {}, seen: {}, born: w.t - (p.age * 365 + day) * DAY, shaped: p.age, ...p };
  w.people.push(o); return o;
}

/** Everybody tires and hungers at their own rate, so a room does not fall asleep in the same minute. */
const pace = (p: Person, salt: number) => 0.85 + (([...p.id].reduce((a, c) => a * 31 + c.charCodeAt(0), salt) % 7) * 0.05);

/** What poison, illness and wounds have done to somebody since a moment. */
export function illness(w: World, p: Person, since: number): WorldEvent[] {
  const out: WorldEvent[] = [], { cause, event, memory } = texts(w.language); if (!p.ill) return out;
  const harm = p.ill.reduce((a, i) => a + i.harm * Math.max(0, Math.min(w.t, i.until) - Math.max(since, i.from)) / 60, 0);
  if (harm && p.ill.some((i) => !i.cause && i.from >= since && i.from < w.t)) { // It begins to work.
    out.push({ t: w.t, kind: 'action', placeId: p.placeId, actorId: p.id, targetId: null, text: event.falls(p.name), weight: 2 });
    if (rouse(w, p)) { remember(p, w.t, memory.feelsSick, 4); p.nextAt = Math.min(p.nextAt, w.t + 1); }
    p.needs.stress = clamp(p.needs.stress + 30, 0, 100);
  }
  const wound = p.ill.find((i) => i.cause)?.cause;
  p.ill = p.ill.filter((i) => i.until > w.t); if (!p.ill.length) delete p.ill;
  if (harm) out.push(...hurt(w, p, harm, wound ?? cause.poison, wound ? cause.wounds : cause.collapse));
  return out;
}

/** Let time pass for bodies. Rates are per hour. */
export function advance(w: World, to: number): WorldEvent[] {
  const hours = Math.max(0, to - w.t) / 60, since = w.t, { cause } = texts(w.language);
  const out: WorldEvent[] = [];
  if (!hours) return out;
  rot(w, hours);
  w.t = Math.max(w.t, to);
  for (const p of living(w)) {
    const n = p.needs, f = w.rules.hungerFactor;
    out.push(...ageing(w, p, hours), ...carrying(w, p, hours)); if (!p.alive) continue;
    // Children tire sooner, and so does whoever is pregnant.
    n.fatigue = clamp(n.fatigue + (p.sleeping ? -12 : 5 * pace(p, 1) * (p.age < 7 ? 1.5 : p.age < 13 || p.pregnant ? 1.2 : 1) * weary(p)) * hours, 0, 100);
    n.stress = clamp(n.stress - (p.sleeping ? 4 : 1.5) * hours, 0, 100);
    // The dead weigh on whoever is with them, up to a point.
    const grief = p.sleeping ? 0 : dread(w, p) * hours; if (grief) n.stress = Math.max(n.stress, Math.min(85, n.stress + grief));
    out.push(...illness(w, p, since)); if (p.alive) out.push(...ailing(w, p, since)); if (!p.alive) continue;
    const well = !p.ill && !p.ails?.some((a) => a.harm);
    if (!w.rules.needs) { if (p.health < 100 && well) p.health = clamp(p.health + 0.5 * hours, 0, 100); continue; }
    n.hunger = clamp(n.hunger + (p.sleeping ? 1.6 : 3) * pace(p, 2) * f * hours, 0, 100);
    n.thirst = clamp(n.thirst + (p.sleeping ? 2.2 : 4.5) * pace(p, 3) * f * hours, 0, 100);
    if (infant(p)) out.push(...tended(w, p));
    const loss = (n.hunger >= 100 ? 0.7 : 0) + (n.thirst >= 100 ? 2.2 : 0);
    if (loss) out.push(...hurt(w, p, loss * hours, n.thirst >= 100 ? cause.thirst : cause.hunger));
    else if (n.hunger < 70 && n.thirst < 70 && well) p.health = clamp(p.health + 0.6 * hours, 0, 100);
  }
  return out;
}

export function useUp(w: World, item: Item, n = 1) {
  item.qty -= n;
  if (item.qty <= 0) w.items = w.items.filter((i) => i !== item);
}

/** Move n pieces of an item somewhere else and merge them with equal ones there. */
export function transfer(w: World, item: Item, n: number, to: { ownerId?: string; placeId?: string; hiddenBy?: string }) {
  const qty = clamp(Math.floor(n), 1, item.qty);
  const dest = { ownerId: to.ownerId ?? null, placeId: to.placeId ?? null, hiddenBy: to.hiddenBy ?? null };
  const { id: _, qty: __, placeId: ___, ownerId: ____, hiddenBy: _____, ...rest } = item;
  // Only what is the same in every respect becomes one pile, so poison and origin never get lost or spread.
  const same = w.items.find((i) => i !== item && i.name === item.name && i.kind === item.kind && i.from === item.from && i.state === item.state && i.age === item.age && i.opens === item.opens && String(i.knows) === String(item.knows) && !i.taint && !item.taint && i.ownerId === dest.ownerId && i.placeId === dest.placeId && i.hiddenBy === dest.hiddenBy);
  if (same) same.qty += qty;
  else w.items.push({ ...structuredClone(rest), id: newId(w, 'i'), qty, ...dest });
  useUp(w, item, qty);
  return qty;
}

/** Connect two places in both directions. */
export function connect(w: World, a: string, b: string) {
  const pa = place(w, a), pb = place(w, b);
  if (!pa || !pb || a === b) return;
  if (!pa.exits.includes(b)) pa.exits.push(b);
  if (!pb.exits.includes(a)) pb.exits.push(a);
}
export function disconnect(w: World, a: string, b: string) {
  const pa = place(w, a), pb = place(w, b);
  if (pa) pa.exits = pa.exits.filter((e) => e !== b);
  if (pb) pb.exits = pb.exits.filter((e) => e !== a);
}
