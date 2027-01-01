/** Bodies: what holds the living back, and what becomes of the dead. Plain rules, no model calls. */
import { ease } from './ails.ts';
import { texts } from './i18n/index.ts';
import { settingOf } from './map.ts';
import { grown } from './minors.ts';
import { type Item, type Person, type Place, type World, type WorldEvent, clamp, place, remember } from './world.ts';

/* ---------- the living ---------- */

export const helpless = (w: World, p: Person) => !!p.bound || (p.out ?? 0) > w.t;
export const lockedIn = (p: Person) => !!p.locked && p.locked === p.placeId;
/** Wakes somebody who sleeps. Whoever is unconscious stays so. */
export function rouse(w: World, p: Person) { if ((p.out ?? 0) > w.t) return false; p.sleeping = false; delete p.out; if (!p.bound) delete p.carriedBy; return true; }
export function knockOut(w: World, p: Person, minutes: number) { letGo(w, p); p.sleeping = true; p.out = w.t + minutes; p.nextAt = p.out; p.doing = texts(w.language).doing.out; }
/** Some have seen so much that the dead weigh less on them. */
const TOUGH = /skrupellos|abgestumpft|abgebrüht|kaltblütig|eiskalt|gefühllos|bestatter|pathologe|gerichtsmedizin|chirurg|sanitäter|söldner|metzger|ruthless|callous|hardened|cold-blooded|unfeeling|undertaker|mortician|patholog|surgeon|paramedic|mercenary|butcher/i;
export const nerve = (p: Person) => (TOUGH.test(`${p.role} ${p.character} ${p.limits ?? ''}`) ? 0.4 : 1);
export const close = (p: Person, id: string) => Math.max(0, p.relations[id]?.value ?? 0) / 100;

/** Who this person knows to be dead. Before 0.3 everybody knew at once, so what happened until then stays known. */
export const aware = (w: World, p: Person) => (p.knows ??= Object.fromEntries(w.people.filter((o) => !o.alive).map((o) => [o.id, true])));

/** Somebody is told of a death by a person who knows. */
export function learn(w: World, p: Person, x: Person) {
  const known = aware(w, p); if (x.alive || known[x.id] === true) return;
  known[x.id] = true; p.needs.stress = clamp(p.needs.stress + (10 + 50 * close(p, x.id)) * nerve(p), 0, 100);
}

/* ---------- carrying ---------- */

/** How much of the strength of a grown person a child has. */
export const might = (p: Pick<Person, 'age'>) => (p.age < 3 ? 0.02 : p.age < 7 ? 0.15 : p.age < 11 ? 0.35 : p.age < 15 ? 0.6 : p.age < 18 ? 0.85 : 1);
const power = (p: Person) => (p.health / 100) * (1 - p.needs.fatigue / 250) * (p.age < 60 ? 1 : p.age < 72 ? 0.75 : 0.5) * might(p);
const weight = (w: World, x: Person) => (!x.alive && stageOf(w, x) === 'bones' ? 0.2 : 0.62) * (x.age < 3 ? 0.15 : x.age < 7 ? 0.3 : x.age < 12 ? 0.5 : x.age < 15 ? 0.8 : 1);
export const burden = (w: World, p: Person) => w.people.find((x) => x.carriedBy?.includes(p.id));
export const holders = (w: World, x: Person) => w.people.filter((p) => p.alive && x.carriedBy?.includes(p.id));
export const liftable = (w: World, x: Person, by: Person[]) => by.reduce((a, p) => a + power(p), 0) >= weight(w, x);
export function letGo(w: World, p: Person) { for (const x of w.people) if (x.carriedBy?.includes(p.id)) { const rest = x.carriedBy.filter((id) => id !== p.id); if (rest.length) x.carriedBy = rest; else delete x.carriedBy; } }

/** Moves a person, and with them what they carry and whoever helps with it. Whoever holds on to them from elsewhere loses their grip. */
export function travel(w: World, p: Person, to: Place): Person | undefined {
  const load = burden(w, p), group = new Set(load ? [p, load, ...holders(w, load)] : [p]);
  for (const x of group) { const own = burden(w, x); if (own) group.add(own); if (!x.alive) x.body = bodyOf(w, x); x.placeId = to.id; delete x.locked; }
  for (const x of w.people) if (x.carriedBy) { x.carriedBy = x.carriedBy.filter((id) => w.people.some((o) => o.id === id && o.placeId === x.placeId)); if (!x.carriedBy.length) delete x.carriedBy; }
  return load;
}
export function lift(w: World, p: Person, x: Person) {
  if (!x.alive) { x.body = bodyOf(w, x); x.body.lies = 'open'; } else letGo(w, x);
  x.carriedBy = [...x.carriedBy ?? [], p.id];
}

/* ---------- the dead ---------- */

export const STAGES = ['fresh', 'stiff', 'limp', 'bloated', 'rotting', 'dried', 'bones', 'gone'] as const;
export type Stage = (typeof STAGES)[number];
export const PARTS = ['flesh', 'bone', 'skull', 'hair', 'teeth', 'clothes'] as const;
export type Part = (typeof PARTS)[number];
export type Body = {
  /** Hours of decay at room temperature, and how many of them were in dry air. */
  decay: number; dry: number;
  lies: 'open' | 'covered' | 'hidden' | 'buried' | 'water';
  /** Who knows where it is, if it is not in the open. */
  knows: string[];
  /** What is still there. Whatever is taken is missing afterwards. */
  left: Record<Part, number>;
  /** What was done to it. */
  marks: ('undressed' | 'washed' | 'laid_out' | 'opened' | 'sewn_up' | 'cut' | 'burnt')[];
  /** The trace that a grave leaves in the place. */
  grave?: string;
};
const WHOLE: Record<Part, number> = { flesh: 30, bone: 20, skull: 1, hair: 1, teeth: 1, clothes: 1 };

const FROZEN = /gefrier|tiefkühl|(?<!\p{L})eis(?!\p{L})|eisig|frost|gefroren|freezer|freezing|(?<!\p{L})ice(?!\p{L})|(?<!\p{L})icy|frozen/iu, CHILLED = /kühlraum|kühlhaus|kühlkammer|eiskeller|cold (?:room|store)|refrigerat/iu;
const COOL = /(?<!\p{L})(?:kalt|kühl|cold|cool|chilly)|unbeheizt|unheated/iu, HOT = /(?<!\p{L})(?:heiß(?!t)|hot(?!\p{L}))|hitze|brütend|glühend|(?<!\p{L})heat(?!\p{L}|er|ing)|sweltering|scorching/iu;
const OUTSIDE = { sea: 1.3, snow: 0.01, meadow: 1.1, forest: 1.1, desert: 1.6, city: 1, cellar: 0.6, rock: 0.5, space: 0.02 }, INSIDE = { sea: 1.2, snow: 0.7, meadow: 1, forest: 1, desert: 1.4, city: 1, cellar: 0.6, rock: 0.5, space: 1 };
/** A freezer in the kitchen does not make the kitchen cold. */
const DEVICES = /\p{L}*(?:schrank|schränke|truhen?|fach|fächer)(?!\p{L})|(?<!\p{L})(?:freezers?|fridges?|refrigerators?|hot (?:plate|tub|water)|cold water)(?!\p{L})/giu;
/** How fast things rot in a place, compared to a room at 20 degrees. */
export function climate(w: World, here: Place | undefined, lies: Body['lies'] = 'open') {
  if (!here) return { rate: 1, dry: false };
  const setting = settingOf(w), text = `${here.name} ${`${here.description} ${here.facts.join(' ')}`.replace(DEVICES, '')}`;
  let rate = here.indoor ? INSIDE[setting] : here.ground === 'snow' ? 0.01 : OUTSIDE[setting];
  if (FROZEN.test(text)) rate = Math.min(rate, 0.01); else if (CHILLED.test(text)) rate = Math.min(rate, 0.12); else if (HOT.test(text)) rate *= 1.6; else if (COOL.test(text)) rate *= 0.5;
  return { rate: rate * (lies === 'buried' ? 0.15 : lies === 'water' ? 0.5 : 1), dry: !here.indoor && (setting === 'desert' || setting === 'space') && lies !== 'buried' && lies !== 'water' };
}
const age = (b: Body, hours: number, { rate, dry }: ReturnType<typeof climate>) => { b.decay += hours * rate; if (dry) b.dry += hours * rate; if (b.decay >= BONES && !(b.dry > b.decay / 2)) Object.assign(b.left, { flesh: 0, hair: 0 }); };
const BONES = 1200;

/** The body of somebody dead. In worlds from before 0.3 it follows from the time of death. */
export function bodyOf(w: World, p: Person): Body {
  if (p.body) return p.body;
  const b: Body = { decay: 0, dry: 0, lies: 'open', knows: [], left: { ...WHOLE }, marks: [] };
  age(b, Math.max(0, w.t - (p.diedAt ?? w.t)) / 60, climate(w, place(w, p.placeId)));
  return b;
}
export function stageOf(w: World, p: Person): Stage {
  const b = bodyOf(w, p), { flesh, bone, skull } = b.left;
  if (!flesh) return bone || skull ? 'bones' : 'gone';
  if (b.decay < 36) return w.t - (p.diedAt ?? w.t) < 180 ? 'fresh' : 'stiff';
  if (b.decay < 84) return 'limp';
  return b.dry > b.decay / 2 ? 'dried' : b.decay < 240 ? 'bloated' : 'rotting';
}
const SMELL: Partial<Record<Stage, number>> = { limp: 1, bloated: 3, rotting: 2 };
const smells = (w: World, p: Person) => { const { lies } = bodyOf(w, p); return lies === 'buried' || lies === 'water' ? 0 : Math.max(0, (SMELL[stageOf(w, p)] ?? 0) - (lies === 'open' ? 0 : 1)); };

export const deadAt = (w: World, placeId: string) => w.people.filter((p) => !p.alive && p.placeId === placeId && stageOf(w, p) !== 'gone');
/** The bodies this person can see, or knows to be here although they are hidden. Without a person: all in the open. */
export const visibleDead = (w: World, placeId: string, viewer?: Person) => deadAt(w, placeId).filter((p) => { const { lies, knows } = bodyOf(w, p); return lies === 'open' || lies === 'covered' || (lies === 'hidden' && !!viewer && knows.includes(viewer.id)); });
/** 0 nothing, 1 faint, 2 strong, 3 hardly bearable. */
export const smellAt = (w: World, placeId: string) => Math.max(0, ...deadAt(w, placeId).map((p) => smells(w, p)));

/** What the body is called. Remains that nobody can recognise have no name for people who do not know whose they are. */
export function bodyName(w: World, x: Person, viewer?: Person) {
  const t = texts(w.language).body_, bones = stageOf(w, x) === 'bones';
  return viewer && aware(w, viewer)[x.id] !== true ? t.unknown[bones ? 1 : 0]! : t.of[bones ? 1 : 0]!(x.name);
}
export function bodyLook(w: World, x: Person) {
  const t = texts(w.language).body_, b = bodyOf(w, x), stage = stageOf(w, x), { rate } = climate(w, place(w, x.placeId), b.lies);
  return [rate <= 0.05 && (stage === 'fresh' || stage === 'stiff') ? t.frozen : t.looks[stage], ...(b.lies === 'open' ? [] : [t.lies[b.lies]]), ...b.marks.map((m) => t.marks[m]), ...(b.left.skull ? [] : [t.headless])].join(', ');
}

/** Time passes for the dead and for what was taken from them. It is added up piece by piece, so it is right after any jump and any move. */
export function rot(w: World, hours: number) {
  for (const p of w.people) if (!p.alive) { p.body = bodyOf(w, p); age(p.body, hours, climate(w, place(w, p.placeId), p.body.lies)); }
  for (const i of w.items) if (i.age !== undefined) i.age += hours * climate(w, place(w, i.placeId ?? w.people.find((p) => p.id === i.ownerId)?.placeId ?? null)).rate;
}
/** Per hour, on top of everything else that weighs on somebody. */
export const dread = (w: World, p: Person) => visibleDead(w, p.placeId, p).reduce((a, x) => a + 2 + 6 * close(p, x.id), 0) * nerve(p) + smellAt(w, p.placeId) * 1.5 * (0.5 + nerve(p) / 2);

/** Whoever is awake sees the dead around them. The first who finds somebody is worth telling. */
export function discover(w: World): WorldEvent[] {
  const { event: e, memory: mem } = texts(w.language), out: WorldEvent[] = [];
  for (const p of w.people) if (p.alive && !p.sleeping) for (const x of visibleDead(w, p.placeId, p)) {
    const known = aware(w, p), stage = stageOf(w, x), lost = stage === 'bones' || stage === 'rotting';
    if (known[x.id] !== undefined) continue;
    known[x.id] = !lost;
    const what = bodyName(w, x, p), first = !w.people.some((o) => o !== p && o.knows?.[x.id] !== undefined);
    remember(p, w.t, mem.foundDead(what, bodyLook(w, x)), 5);
    p.needs.stress = clamp(p.needs.stress + (20 + 50 * close(p, x.id)) * nerve(p), 0, 100);
    p.nextAt = Math.min(p.nextAt, w.t + 1);
    out.push({ t: w.t, kind: 'action', placeId: p.placeId, actorId: p.id, targetId: x.id, text: e.findsDead(p.name, texts(w.language).body_.of[stage === 'bones' ? 1 : 0]!(x.name)), weight: first ? 3 : 1 });
  }
  return out;
}

/* ---------- what is taken from the dead ---------- */

/** After how many hours at room temperature food from a body has gone bad. */
const KEEPS = { raw: 30, cooked: 72, smoked: 1500, dried: 2500 };
export const spoiled = (i: Item) => i.age !== undefined && i.age > KEEPS[i.state ?? 'raw'];
export const human = (i: Item) => i.part === 'flesh';
/** What a thing is called for this person. What they cannot know is not in the name. */
export function itemName(w: World, i: Item, viewer: Person | null) {
  // Whoever cut it from remains nobody could recognise knows that it is human, but not whose it was.
  const t = texts(w.language).items, notes = [...(viewer && i.from && i.knows?.includes(viewer.id) ? [aware(w, viewer)[i.from] === true ? t.from(w.people.find((p) => p.id === i.from)?.name ?? '') : t.fromUnknown] : []), ...(viewer && i.taint?.knows.includes(viewer.id) ? [t.tainted] : []), ...(spoiled(i) ? [t.spoiled] : [])];
  return notes.length ? `${i.name} (${notes.join(', ')})` : i.name;
}
/** Everything there is to know about a thing, for the user. */
export function itemTruth(w: World, i: Item) {
  const t = texts(w.language).items, notes = [...(i.from ? [t.from(w.people.find((p) => p.id === i.from)?.name ?? '')] : []), ...(i.taint ? [t.tainted] : []), ...(spoiled(i) ? [t.spoiled] : [])];
  return notes.length ? `${i.name} (${notes.join(', ')})` : i.name;
}
/** Takes a part of a body. A body only gives what is still on it. */
export function takePart(w: World, x: Person, part: Part, qty: number, by: Person | null, knows: string[]): number {
  const b = (x.body = bodyOf(w, x)), n = grown(x) ? clamp(Math.floor(qty), 0, b.left[part]) : 0; // A dead child is left whole.
  if (!n) return 0;
  const t = texts(w.language).items;
  b.left[part] -= n;
  const mark = part === 'clothes' ? 'undressed' : part === 'hair' ? null : 'cut';
  if (mark && !b.marks.includes(mark)) b.marks.push(mark);
  if (by && part === 'flesh') infect(w, by, x);
  w.items.push({ id: `i${w.nextId++}`, name: part === 'flesh' ? t.flesh.raw : t.parts[part], kind: part === 'flesh' ? 'food' : part === 'bone' ? 'tool' : 'other', qty: n, placeId: by ? null : x.placeId, ownerId: by?.id ?? null, hiddenBy: null, from: x.id, part, knows, ...(part === 'flesh' && { state: 'raw' as const, age: b.decay }) });
  return n;
}
export const hasBlade = (w: World, p: Person) => w.items.some((i) => (i.ownerId === p.id || (i.placeId === p.placeId && (!i.hiddenBy || i.hiddenBy === p.id))) && (i.kind === 'weapon' || i.kind === 'tool') && /messer|axt|beil|säge|schere|skalpell|klinge|scherbe|machete|dolch|schwert|knife|axe|saw|scissor|scalpel|blade|cleaver|shard|dagger|sword/i.test(i.name));
export const DEEDS = ['covered', 'uncovered', 'hidden', 'buried', 'dug_up', 'burnt', 'put_in_water', 'taken_out_of_water', 'washed', 'laid_out', 'undressed', 'opened', 'sewn_up', 'found'] as const;
export type Deed = (typeof DEEDS)[number];
const SOFT = new Set(['earth', 'sand', 'grass', 'snow']);
export const watery = (o: Place) => o.ground === 'water' || o.props.some((x) => x === 'pool' || x === 'well' || x === 'pier' || x === 'boat') || /wasser|(?<!\p{L})(?:see|meer|fluss|bach|teich|water|sea|lake|river|pond)(?!\p{L})/iu.test(`${o.name} ${o.description}`);
/** What this person can do with a body here and now. The model chooses from this and nothing else. */
export function deeds(w: World, x: Person, p: Person, minutes: number): { done: Deed[]; parts: Part[] } {
  const b = bodyOf(w, x), here = place(w, x.placeId)!, bones = stageOf(w, x) === 'bones', blade = hasBlade(w, p);
  if ((b.lies === 'hidden' || b.lies === 'buried') && !b.knows.includes(p.id)) return { done: ['found'], parts: [] };
  if (b.lies === 'buried') return { done: minutes >= 20 ? ['dug_up'] : [], parts: [] };
  if (b.lies === 'water') return { done: ['taken_out_of_water'], parts: [] };
  const done: Deed[] = [...(b.lies === 'open' ? ['covered', 'hidden'] as const : ['uncovered'] as const), 'washed', 'laid_out'];
  if (SOFT.has(here.ground) && minutes >= 40) done.push('buried');
  if (watery(here)) done.push('put_in_water');
  if (minutes >= 60 && !b.marks.includes('burnt')) done.push('burnt');
  if (!grown(x)) return { done, parts: [] }; // Nobody undresses or cuts up a dead child.
  if (b.left.clothes) done.push('undressed');
  if (!bones && blade && !b.marks.includes('opened')) done.push('opened');
  if (!bones && b.marks.includes('opened') && !b.marks.includes('sewn_up')) done.push('sewn_up');
  return { done, parts: PARTS.filter((k) => b.left[k] > 0 && (k === 'clothes' || (k === 'flesh' ? blade && !bones : blade || bones))) };
}
/** Does it. `knows` is who sees it. */
export function doTo(w: World, x: Person, done: Deed, p: Person | null, knows: string[]) {
  const b = (x.body = bodyOf(w, x)), here = place(w, x.placeId)!, { grave } = texts(w.language).body_;
  const mark = (m: Body['marks'][number]) => { if (!b.marks.includes(m)) b.marks.push(m); };
  const lay = (lies: Body['lies']) => {
    if (b.lies === 'buried' && lies !== 'buried' && !deadAt(w, here.id).some((o) => o !== x && o.body?.grave)) here.facts = here.facts.filter((f) => f !== b.grave);
    if (lies !== 'buried') delete b.grave;
    b.lies = lies; delete x.carriedBy;
  };
  switch (done) {
    case 'covered': lay('covered'); break;
    case 'uncovered': case 'dug_up': case 'taken_out_of_water': case 'found': lay('open'); break;
    case 'hidden': lay('hidden'); b.knows = [...knows]; break;
    case 'buried': lay('buried'); b.knows = [...knows]; b.grave = grave; if (!here.facts.includes(grave)) here.facts = [...here.facts, grave].slice(-6); break;
    case 'put_in_water': lay('water'); break;
    case 'burnt': mark('burnt'); Object.assign(b.left, { flesh: 0, hair: 0, clothes: 0 }); break;
    case 'undressed': takePart(w, x, 'clothes', 1, null, knows); break;
    default: mark(done);
  }
  // Illness needs a way in: rotten flesh and an open wound.
  if (p && (done === 'opened' || done === 'sewn_up')) infect(w, p, x);
}
export function infect(w: World, p: Person, x: Person) { const s = stageOf(w, x); if (p.health < 60 && (s === 'bloated' || s === 'rotting')) sicken(w, p, 25, 48, 360); }
/** Water with a body in it makes people ill after a while. */
export const foul = (w: World, placeId: string) => deadAt(w, placeId).some((x) => x.body?.lies === 'water' && x.body.left.flesh > 0 && x.body.decay > 36);
/** Whole again, and nothing of it is left anywhere else. */
export function restore(w: World, p: Person) {
  const grave = p.body?.grave, here = place(w, p.placeId);
  if (grave && here) here.facts = here.facts.filter((f) => f !== grave);
  delete p.body; delete p.carriedBy;
  w.items = w.items.filter((i) => i.from !== p.id);
  for (const o of w.people) if (o.knows) delete o.knows[p.id];
}

/* ---------- poison and illness ---------- */

/** `harm` is spread over the hours. With a cause it is a wound, otherwise poison or illness. */
export function sicken(w: World, p: Person, harm: number, hours: number, delay = 0, cause?: string) { (p.ill ??= []).push({ from: w.t + delay, until: w.t + delay + hours * 60, harm: harm / hours, ...(cause && { cause }) }); }
export const soothe = (p: Person, rest: number) => { for (const i of p.ill ?? []) i.harm *= rest; ease(p, rest); };
/** Those who live on bury somebody they know of, in the nearest soft ground. What lies hidden stays hidden. Says where. */
export function bury(w: World, x: Person): string | null {
  const { lies } = bodyOf(w, x), now = place(w, x.placeId), soft = (o?: Place) => !!o && !o.indoor && SOFT.has(o.ground), to = soft(now) ? now! : w.places.find((o) => soft(o)); if (x.alive || !to || (lies !== 'open' && lies !== 'covered')) return null;
  const all = w.people.filter((o) => o.alive); for (const o of all) learn(w, o, x);
  delete x.carriedBy; x.placeId = to.id; doTo(w, x, 'buried', null, all.map((o) => o.id)); return to.name;
}
