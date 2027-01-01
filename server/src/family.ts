/** Families: who belongs to whom, love, pregnancy, birth and growing up. Plain rules, no model calls. */
import { inborn } from './ails.ts';
import { helpless, human, nerve, rouse, sicken, spoiled } from './body.ts';
import type { Gender } from './cast.ts';
import { ways } from './doors.ts';
import { texts } from './i18n/index.ts';
import { GROWN, grown } from './minors.ts';
import { addPerson, type Bond, clamp, hurt, living, type Person, person, place, present, random, relate, remember, useUp, type World, type WorldEvent } from './world.ts';

// The world imports this file, so its own DAY is not there yet when this line runs.
const DAY = 1440;
export const YEAR = 365 * DAY, MONTH = YEAR / 12;
/** So many people live in a world at most. Nobody new is on the way once it is full. */
export const MOST_PEOPLE = 24;
/** Too small to decide anything. They follow plain rules and cost no model call. */
export const TALKS = 3;
export const infant = (p: Pick<Person, 'age'>) => p.age < TALKS;
/** Everybody who decides for themselves. */
export const thinking = (w: World) => living(w).filter((p) => !infant(p));
export const months = (w: Pick<World, 't'>, p: Person) => Math.floor((w.t - (p.born ?? w.t - p.age * YEAR)) / MONTH);

/* ---------- who belongs to whom ---------- */

const all = (w: World, ids: string[] = []) => ids.map((id) => person(w, id)).filter((p) => !!p);
export const parentsOf = (w: World, p: Person) => all(w, p.parents);
export const childrenOf = (w: World, p: Person) => w.people.filter((o) => o.parents?.includes(p.id));
/** The one they are together with, as long as both live. */
export const partnerOf = (w: World, p: Person) => { const o = person(w, p.partner?.id ?? null); return o?.alive && o.partner?.id === p.id ? o : undefined; };
/** Nobody is somebody's parent without being at least so many years older. */
export const APART = 16;
/** Whether two people are related, going by who their parents are. For a draft, where everybody is only a name. */
export function sameBlood(people: { name: string; parents?: string[] }[], a: string, b: string): boolean {
  const up = (n: string) => { const out = new Set([n]); for (const x of out) for (const o of people.find((p) => p.name === x)?.parents ?? []) out.add(o); return out; }, x = up(a);
  return [...up(b)].some((n) => x.has(n));
}
/** Says who the parents of somebody are, the mother first. False if they cannot be, or if a couple would turn out to be family. */
export function setParents(w: World, p: Person, ids: string[]): boolean {
  const list = all(w, [...new Set(ids)]).sort((a, b) => Number(b.gender === 'woman') - Number(a.gender === 'woman')), was = p.parents;
  if (list.length !== ids.length || list.length > 2 || list.some((o) => o === p || o.age - p.age < APART)) return false;
  p.parents = list.map((o) => o.id);
  if (w.people.some((x) => { const y = partnerOf(w, x); return !!y && related(w, x, y); })) { if (was) p.parents = was; else delete p.parents; return false; }
  const { note } = texts(w.language).family; for (const o of list) { o.relations[p.id] ??= { value: 75, note: note.child }; p.relations[o.id] ??= { value: 70, note: '' }; }
  return true;
}
/** By blood, so the real father counts as well. */
const blood = (w: World, p: Person) => all(w, [...(p.parents ?? []), ...(p.father ? [p.father] : [])]);
const ancestors = (w: World, p: Person) => { const out = new Set<Person>(); for (let edge = blood(w, p); edge.length; edge = edge.flatMap((o) => blood(w, o)).filter((o) => !out.has(o))) for (const o of edge) out.add(o); return out; };

export type Kin = 'married' | 'engaged' | 'couple' | 'parent' | 'child' | 'sibling' | 'grandparent' | 'grandchild' | 'stepparent' | 'stepchild' | 'uncle' | 'nephew' | 'cousin';
/** What `o` is to `p`, as far as everybody knows. */
export function kin(w: World, p: Person, o: Person): Kin | null {
  if (p === o) return null;
  if (p.partner?.id === o.id && o.partner?.id === p.id) return p.partner.as;
  const of = (x: Person) => x.parents ?? [], up = (x: Person) => parentsOf(w, x).flatMap(of), meet = (a: string[], b: string[]) => a.some((id) => b.includes(id));
  if (of(p).includes(o.id)) return 'parent'; if (of(o).includes(p.id)) return 'child';
  if (meet(of(p), of(o))) return 'sibling';
  if (up(p).includes(o.id)) return 'grandparent'; if (up(o).includes(p.id)) return 'grandchild';
  if (p.raisedBy?.includes(o.id)) return 'stepparent'; if (o.raisedBy?.includes(p.id)) return 'stepchild';
  if (meet(up(p), of(o))) return 'uncle'; if (meet(up(o), of(p))) return 'nephew';
  return meet(up(p), up(o)) ? 'cousin' : null;
}
/** Related by blood or brought up together. */
export function related(w: World, a: Person, b: Person): boolean {
  const k = kin(w, a, b); if (k && k !== 'married' && k !== 'engaged' && k !== 'couple') return true;
  const x = ancestors(w, a), y = ancestors(w, b); if (x.has(b) || y.has(a)) return true;
  const raised = (p: Person) => new Set([...blood(w, p).map((o) => o.id), ...(p.raisedBy ?? [])]), ra = raised(a), rb = raised(b);
  if ([...ra].some((id) => rb.has(id))) return true;
  return [...x].some((o) => rb.has(o.id)) || [...y].some((o) => ra.has(o.id));
}
/** Parents, those who live with a parent, and everybody else who brings them up. */
export const guardians = (w: World, c: Person) => [...new Set([...parentsOf(w, c), ...parentsOf(w, c).flatMap((o) => partnerOf(w, o) ?? []), ...all(w, c.raisedBy)])].filter((o) => o.alive && o !== c);
export const familyOf = (w: World, p: Person) => (o: Person) => kin(w, p, o) !== null || related(w, p, o);

/* ---------- love ---------- */

/**
 * Whether there can be anything between two people at all. Both are grown up, they are no family, and neither of them was
 * already grown up around the other one while that one was still a child.
 */
export const mayLove = (w: World, a: Person, b: Person) => a !== b && a.alive && b.alive && grown(a) && grown(b) && !a.elders?.includes(b.id) && !b.elders?.includes(a.id) && !related(w, a, b);

export const ASKS = ['court', 'propose', 'marry', 'intimate'] as const;
export type AskKind = (typeof ASKS)[number];
/** Something two people only do together. The other one decides for themselves. */
export type Question = { kind: AskKind; by: string; to: string; prevent?: boolean };
export type Answer = { thought?: string; yes: 'yes' | 'no'; words?: string; mood?: string; prevent?: boolean };
/** How long a no holds, in minutes. */
const HOLDS: Record<AskKind, number> = { court: 3 * DAY, propose: 7 * DAY, marry: DAY, intimate: DAY / 2 };
const feels = (a: Person, b: Person) => a.relations[b.id]?.value ?? 0;

export function mayAsk(w: World, kind: AskKind, a: Person, b: Person): boolean {
  if (!mayLove(w, a, b) || a.placeId !== b.placeId || a.sleeping || b.sleeping || helpless(w, a) || helpless(w, b)) return false;
  if (w.t - (a.refused?.[`${kind} ${b.id}`] ?? -1e9) < HOLDS[kind]) return false;
  const bond = partnerOf(w, a) === b ? a.partner!.as : null;
  switch (kind) {
    case 'court': return !partnerOf(w, a) && !partnerOf(w, b) && feels(a, b) >= 25;
    case 'propose': return bond === 'couple';
    case 'marry': return bond === 'engaged';
    // Nobody else is awake here, and there is no child in the room, asleep or not.
    case 'intimate': return (!!bond || feels(a, b) >= 40) && [a, b].every((p) => p.health >= 35 && w.t - (p.closeAt ?? -1e9) >= DAY / 2) && present(w, a.placeId).every((o) => o === a || o === b || (o.sleeping && grown(o)));
  }
}

/** Ties two people together, or ties them closer. Whoever moves in with a parent brings up their children from then on. */
export function join(w: World, a: Person, b: Person, as: Bond) {
  const child = a.partner?.id === b.id ? a.partner.child ?? b.partner?.child : undefined;
  for (const [p, o] of [[a, b], [b, a]] as const) {
    p.partner = { id: o.id, as, since: w.t, ...(child !== undefined && { child }) };
    for (const c of childrenOf(w, o)) if (!grown(c) && !c.parents?.includes(p.id) && !c.raisedBy?.includes(p.id)) (c.raisedBy ??= []).push(p.id);
  }
}
export function part(a: Person, b: Person) { delete a.partner; delete b.partner; }

const event = (w: World, p: Person, text: string, weight: number, targetId: string | null = null): WorldEvent => ({ t: w.t, kind: 'action', placeId: p.placeId, actorId: p.id, targetId, text, weight });
const see = (w: World, p: Person, text: string, weight: number, but: Person[] = []) => { for (const o of present(w, p.placeId)) if (o !== p && !but.includes(o) && !o.sleeping) remember(o, w.t, text, weight); };

/** What comes of a question once the other one has answered. */
export function settle(w: World, q: Question, r: Answer): WorldEvent[] {
  const a = person(w, q.by), b = person(w, q.to); if (!a || !b || !mayAsk(w, q.kind, a, b)) return [];
  const { family: f, memory: mem } = texts(w.language), out: WorldEvent[] = [], t = w.t;
  if (r.mood) b.mood = r.mood;
  if (r.thought) { out.push({ ...event(w, b, r.thought, 0), kind: 'thought' }); remember(b, t, mem.thought(r.thought), 0.4); }
  const words = r.words?.replace(/^[\s„“”"»«]+|[\s„“”"»«]+$/g, '').trim();
  if (words) { out.push({ ...event(w, b, words, 0, a.id), kind: 'speech' }); remember(b, t, mem.said(a.name, words), 0.8); if (!a.sleeping) remember(a, t, mem.saidToYou(b.name, words), 1.4); see(w, b, mem.saidTo(b.name, a.name, words), 0.9, [a]); }
  a.nextAt = Math.min(a.nextAt, t + 2);
  if (r.yes !== 'yes') {
    (a.refused ??= {})[`${q.kind} ${b.id}`] = t;
    out.push(event(w, b, f.refuses[q.kind](b.name, a.name), q.kind === 'marry' ? 3 : q.kind === 'propose' ? 2 : 1, a.id));
    remember(a, t, f.refusedYou[q.kind](b.name), q.kind === 'intimate' ? 1.5 : 4); remember(b, t, f.youRefused[q.kind](a.name), q.kind === 'intimate' ? 1 : 3);
    a.needs.stress = clamp(a.needs.stress + (q.kind === 'intimate' ? 5 : 20) * nerve(a), 0, 100);
    if (q.kind !== 'intimate') { const x = relate(w, a, b, q.kind === 'marry' ? -25 : -8, f.note.refused); if (x) out.push(x); }
    return out;
  }
  const both = (delta: number, note: string) => { for (const [x, y] of [[a, b], [b, a]] as const) { const e = relate(w, x, y, delta, note); if (e) out.push(e); } };
  const calm = (by: number) => { for (const p of [a, b]) p.needs.stress = clamp(p.needs.stress - by, 0, 100); };
  const told = (text: (x: string, y: string) => string, you: (x: string) => string, weight: number, seen: number) => { out.push(event(w, a, text(a.name, b.name), weight, b.id)); remember(a, t, you(b.name), 5); remember(b, t, you(a.name), 5); see(w, a, text(a.name, b.name), seen, [b]); };
  switch (q.kind) {
    case 'court': join(w, a, b, 'couple'); told(f.couple, f.youCouple, 2, 3); both(15, f.note.couple); calm(15); break;
    case 'propose': join(w, a, b, 'engaged'); told(f.engaged, f.youEngaged, 2, 3); both(10, f.note.engaged); calm(15); break;
    case 'marry': join(w, a, b, 'married'); told(f.wed, f.youWed, 3, 4); both(12, f.note.married); calm(20); for (const o of present(w, a.placeId)) if (!o.sleeping) o.needs.stress = clamp(o.needs.stress - 10, 0, 100); break;
    // One sentence of ours, and no more than that.
    case 'intimate': {
      out.push(event(w, a, f.close(a.name, b.name), 1, b.id)); for (const [x, y] of [[a, b], [b, a]] as const) { remember(x, t, f.youClose(y.name), 3); x.closeAt = t; x.nextAt = t + 45; x.doing = f.together(y.name); }
      both(6, ''); calm(25);
      const safe = !!q.prevent || !!r.prevent; if (partnerOf(w, a) === b && mayConceive(w, a, b)) a.partner!.child = b.partner!.child = !safe;
      conceive(w, a, b, safe); break;
    }
  }
  return out;
}

/** Somebody leaves the other one. That takes no yes. */
export function leave(w: World, a: Person, b: Person): WorldEvent[] {
  const { family: f } = texts(w.language), wed = a.partner?.as === 'married', out = [event(w, a, (wed ? f.divorces : f.parts)(a.name, b.name), wed ? 3 : 2, b.id)];
  part(a, b); remember(a, w.t, (wed ? f.youDivorce : f.youPart)(b.name), 5); remember(b, w.t, (wed ? f.divorcesYou : f.partsYou)(a.name), 5); see(w, a, (wed ? f.divorces : f.parts)(a.name, b.name), 3, [b]);
  b.needs.stress = clamp(b.needs.stress + (wed ? 45 : 30) * nerve(b), 0, 100); b.nextAt = Math.min(b.nextAt, w.t + 2);
  const r = relate(w, b, a, wed ? -35 : -25, f.note.left); if (r) out.push(r);
  return out;
}

/* ---------- pregnancy and birth ---------- */

const pair = (a: Person, b: Person) => { const she = [a, b].find((p) => p.gender === 'woman'), he = [a, b].find((p) => p.gender === 'man'); return she && he ? { she, he } : null; };
const fertile = (w: World, p: Person) => p.alive && !p.pregnant && p.age >= GROWN && p.age <= 46 && living(w).length + w.people.filter((o) => o.pregnant).length < MOST_PEOPLE && !childrenOf(w, p).some((c) => c.born !== undefined && w.t - c.born < 60 * DAY);
/** Whether a child can come of it, so that it is worth asking whether they want one. */
export const mayConceive = (w: World, a: Person, b: Person) => { const x = pair(a, b); return !!x && mayLove(w, a, b) && fertile(w, x.she); };
const youth = (p: Person) => (p.age < 35 ? 1 : p.age < 40 ? 0.5 : 0.15);
/** Whether somebody can be made pregnant by a draft or by the user. */
export const mayCarry = (p: Pick<Person, 'age' | 'gender'>) => p.gender === 'woman' && grown(p) && p.age <= 50;
/** Somebody is pregnant from the start, in the month that was given. The father is whoever she is together with, or nobody anybody knows of. */
export function expecting(w: World, p: Person, month: number) { const he = partnerOf(w, p), since = w.t - Math.round((month - 0.5) * 30) * DAY; p.pregnant = { by: he?.gender === 'man' ? he.id : '', since, due: since + (270 + Math.round(random(w) * 8)) * DAY, ...(month > 1 && { known: true as const }) }; }
/** One in twelve comes too early, and now and then there are two. */
function expect(w: World, she: Person, he: Person, forced = false) { const early = random(w) < 0.08, twins = random(w) < 0.016, x = random(w); she.pregnant = { by: he.id, since: w.t, due: w.t + Math.round((early ? 175 + x * 70 : 256 + x * 20) * DAY), ...(twins && { twins: true as const }), ...(forced && { forced: true as const }) }; }
/** A few cannot have children, and nobody knows it beforehand. */
export const barren = (p: Person) => p.sterile ?? [...p.id + p.name].reduce((a, c) => (a * 33 + c.charCodeAt(0)) >>> 0, 5381) % 100 < 6;
/** Six days of every 28 count, on all others hardly anything happens. */
export function conceive(w: World, a: Person, b: Person, safe: boolean, forced = false) {
  const x = pair(a, b); if (!x || !mayConceive(w, a, b) || barren(a) || barren(b)) return;
  const day = (w.t / DAY + [...x.she.id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7)) % 28;
  if (random(w) < (day >= 10 && day < 16 ? 0.24 : 0.01) * youth(x.she) * (safe ? 0.04 : 1)) expect(w, x.she, x.he, forced);
}
/** The same for a stretch of time that nobody decides in, for everybody who is together. */
export function conceiveDuring(w: World, hours: number) {
  for (const a of living(w)) {
    const b = partnerOf(w, a); if (!b || a.gender !== 'woman' || !mayConceive(w, a, b) || barren(a) || barren(b)) continue;
    const wish = a.partner!.child ?? b.partner!.child, daily = (wish ? 0.008 : wish === undefined ? 0.0015 : 0.0001) * youth(a);
    if (random(w) < 1 - (1 - daily) ** (hours / 24)) expect(w, a, b);
  }
}
/** In which month somebody is, 0 if they are not pregnant or do not know it yet. */
export const monthOf = (w: World, p: Person) => (p.pregnant?.known ? Math.min(9, Math.floor((w.t - p.pregnant.since) / DAY / 30) + 1) : 0);
/** From now on everybody sees it. */
export const showing = (w: World, p: Person) => monthOf(w, p) >= 5;

/** Time passes for whoever is pregnant. */
export function carrying(w: World, p: Person, hours: number): WorldEvent[] {
  const g = p.pregnant; if (!g) return [];
  const { family: f } = texts(w.language), days = (w.t - g.since) / DAY, out: WorldEvent[] = [];
  if (!g.known && days >= 32) {
    g.known = true; out.push(event(w, p, f.expects(p.name), 2)); remember(p, w.t, f.youExpect, 5); p.nextAt = Math.min(p.nextAt, w.t + 5);
    const he = person(w, g.by), mate = partnerOf(w, p); if (he && he !== mate) remember(p, w.t, f.fatherIs(he.name, mate?.name ?? null), 5);
  }
  const daily = (days < 84 ? 0.0016 : 0.0001) * (p.age > 37 ? 2 : 1) + (p.health < 35 ? 0.02 : 0) + (p.needs.hunger >= 100 ? 0.01 : 0);
  if (w.rules.death && days < 250 && random(w) < 1 - (1 - daily) ** (hours / 24)) out.push(...miscarry(w, p));
  return out;
}
/** She loses the child, by itself or because of what was done to her. Before she knew of it, nobody notices. */
export function miscarry(w: World, p: Person, text = texts(w.language).family.loses, you = texts(w.language).family.youLose): WorldEvent[] {
  const g = p.pregnant; if (!g) return []; delete p.pregnant; if (!g.known) return [];
  remember(p, w.t, you, 5); p.health = Math.max(5, p.health - 15); p.needs.stress = clamp(p.needs.stress + 45, 0, 100);
  const o = partnerOf(w, p); if (o) { remember(o, w.t, text(p.name), 5); o.needs.stress = clamp(o.needs.stress + 25, 0, 100); o.nextAt = Math.min(o.nextAt, w.t + 2); }
  return [event(w, p, text(p.name), 3)];
}
/** Until when somebody can end a pregnancy, in days. */
const ENDS = 160;
export const mayEnd = (w: World, p: Person) => grown(p) && !!p.pregnant?.known && w.t - p.pregnant.since < ENDS * DAY;
/** She ends it. That is up to her alone, and only those who are there learn of it. */
export function endPregnancy(w: World, p: Person): WorldEvent[] {
  if (!mayEnd(w, p)) return [];
  const { family: f, cause } = texts(w.language), skilled = present(w, p.placeId).some((o) => o !== p && MEDIC.test(o.role)); delete p.pregnant;
  remember(p, w.t, f.youEnd, 5); see(w, p, f.ends(p.name), 4); p.health = Math.max(5, p.health - 8); p.needs.stress = clamp(p.needs.stress + 15, 0, 100);
  const out = [event(w, p, f.ends(p.name), 3)]; if (!skilled && random(w) < 0.03) { if (w.rules.death) sicken(w, p, 35, 24, 0, cause.end); out.push(event(w, p, f.endsBadly(p.name), 2)); }
  return out;
}
/** A child that does not live when its time has come. The earlier it comes, the more often. */
export function stillborn(w: World, p: Person): WorldEvent[] | null {
  const g = p.pregnant; if (!g || !w.rules.death) return null;
  const days = (w.t - g.since) / DAY, risk = (days < 182 ? 0.5 : days < 210 ? 0.15 : days < 245 ? 0.03 : 0.004) * (p.health < 35 ? 4 : 1); if (random(w) >= risk) return null;
  g.known = true; const { family: f } = texts(w.language); return miscarry(w, p, f.stillborn, f.youStillborn);
}
/** Children here whom nobody brings up any more. */
export const orphans = (w: World, p: Person) => (grown(p) ? present(w, p.placeId).filter((c) => c !== p && !grown(c) && !guardians(w, c).length) : []);
/** Somebody takes a child as their own, and whoever they are together with does so too. */
export function adopt(w: World, p: Person, c: Person): WorldEvent[] {
  const { family: f } = texts(w.language), mate = partnerOf(w, p), all = [p, ...(mate ? [mate] : [])];
  for (const o of all) { if (!c.raisedBy?.includes(o.id)) (c.raisedBy ??= []).push(o.id); relate(w, c, o, 25, ''); relate(w, o, c, 25, f.note.child); }
  remember(p, w.t, f.youAdopt(c.name), 5); if (!infant(c)) remember(c, w.t, f.adoptsYou(p.name), 5); see(w, p, f.adopts(p.name, c.name), 3, [c]);
  return [event(w, p, f.adopts(p.name, c.name), 3, c.id)];
}
/** Everybody whose child comes now. */
export const labour = (w: World) => living(w).filter((p) => p.pregnant && p.pregnant.due <= w.t);

const MEDIC = /hebamme|ärzt|arzt|doktor|medizin|sanitäter|krankenschwester|pflege|midwife|doctor|physician|nurse|medic|surgeon/i;
const nearby = (w: World, p: Person) => { const here = place(w, p.placeId), next = here ? ways(w, here).map((o) => o.id) : []; return living(w).filter((o) => o !== p && (o.placeId === p.placeId || next.includes(o.placeId))); };

/** A name nobody has yet, in case the parents come up with none. */
export function spareName(w: World, gender: Gender): string {
  const list = texts(w.language).family.names[gender === 'man' ? 0 : 1]!, free = list.filter((n) => !w.people.some((p) => p.name === n)), name = (free.length ? free : list)[Math.floor(random(w) * (free.length || list.length))]!;
  if (free.length) return name; let n = 2; while (w.people.some((p) => p.name === `${name} ${n}`)) n++; return `${name} ${n}`;
}

/** A child is born. Help makes it safer, and nobody sleeps through it in the same room. `cared`: in a jump nobody can decide to help, so whoever lives there is taken to have done it. */
export function deliver(w: World, m: Person, name: string, gender: Gender, cared = false): WorldEvent[] {
  const g = m.pregnant; if (!g) return [];
  // The second of two comes right after the first.
  const days = (w.t - g.since) / DAY; if (g.twins) delete g.twins; else delete m.pregnant;
  const { family: f, cause, doing } = texts(w.language), he = person(w, g.by), dad = partnerOf(w, m) ?? (g.forced ? undefined : he), parents = [m, ...(dad ? [dad] : [])];
  const help = present(w, m.placeId).filter((o) => o !== m && grown(o) && rouse(w, o) && !helpless(w, o)), skilled = help.some((o) => MEDIC.test(o.role)) || (cared && living(w).some((o) => o !== m && grown(o)));
  rouse(w, m);
  const c = addPerson(w, { name, age: 0, gender, born: w.t, shaped: 0, ...f.baby, secret: '', placeId: m.placeId, needs: { hunger: 30, thirst: 30, fatigue: 50, stress: 10 }, nextAt: w.t + 180, parents: parents.map((p) => p.id), ...(he && he !== dad && { father: he.id }) });
  const out = [event(w, m, f.born(m.name, name, gender === 'man'), 3, c.id)];
  m.health = Math.max(5, m.health - 12); m.needs.fatigue = Math.max(m.needs.fatigue, 90); m.needs.stress = clamp(m.needs.stress + 10, 0, 100); m.doing = doing.resting; m.nextAt = Math.min(m.nextAt, w.t + 30);
  for (const p of parents) { p.relations[c.id] = { value: g.forced ? 30 : 75, note: f.note.child }; c.relations[p.id] = { value: 70, note: '' }; }
  for (const o of parentsOf(w, m).concat(dad ? parentsOf(w, dad) : [], childrenOf(w, m))) if (o !== c && o.alive && !infant(o)) o.relations[c.id] ??= { value: 35, note: '' };
  remember(m, w.t, f.youBore(name, gender === 'man'), 5); if (dad?.alive) { remember(dad, w.t, f.yourChild(m.name, name, gender === 'man'), 5); dad.nextAt = Math.min(dad.nextAt, w.t + 5); }
  for (const o of nearby(w, m)) if (o !== dad && o !== c && !o.sleeping) remember(o, w.t, (help.includes(o) ? f.helpedBirth : f.sawBirth)(m.name, name), 4);
  // What can go wrong goes wrong less often with somebody there who knows what to do.
  const risk = (skilled ? 0.01 : help.length ? 0.015 : 0.05) * (m.age > 38 ? 1.8 : 1) * (m.health < 50 ? 2 : 1);
  if (random(w) < risk) { if (w.rules.death) sicken(w, m, skilled ? 30 : 75, 18, 0, cause.birth); m.health = Math.max(5, m.health - 20); out.push(event(w, m, f.hardBirth(m.name), 3)); for (const o of help) { remember(o, w.t, f.hardBirth(m.name), 5); o.nextAt = Math.min(o.nextAt, w.t + 1); } }
  const early = days < 245; if (early) { c.health = 75; out.push(event(w, c, f.early(name), 2)); remember(m, w.t, f.early(name), 4); }
  if (random(w) < Math.max(risk, days < 210 ? 0.45 : early ? 0.12 : 0)) { if (w.rules.death) sicken(w, c, skilled ? (days < 210 ? 40 : 20) : 55, 36, 0, cause.birth); c.health = 55; out.push(event(w, c, f.weakChild(name), 2)); remember(m, w.t, f.weakChild(name), 5); }
  return [...out, ...inborn(w, c)];
}

/* ---------- small children ---------- */

const edible = (w: World, o: Person, c: Person) => w.items.find((i) => i.qty > 0 && (i.kind === 'food' || i.kind === 'drink') && (i.ownerId === o.id || (!i.hiddenBy && (i.placeId === o.placeId || i.placeId === c.placeId))) && !human(i) && !spoiled(i) && !i.taint);
/** Who looks after a small child right now: the family, or whoever is there if nobody of them is left. */
export function minders(w: World, c: Person): Person[] {
  const near = nearby(w, c).filter((o) => o.age >= 14 && !helpless(w, o)), own = guardians(w, c), kept = near.filter((o) => own.includes(o) || (grown(o) && !own.length));
  return kept.sort((a, b) => Number(b.placeId === c.placeId) - Number(a.placeId === c.placeId) || own.indexOf(a) - own.indexOf(b));
}
/** Feeding and changing happen without a decision, day and night. They cost sleep, and after the first year food. Without anybody near the child cries. */
export function tended(w: World, c: Person): WorldEvent[] {
  const n = c.needs, { family: f } = texts(w.language);
  for (const o of minders(w, c)) while (n.hunger >= 45 || n.thirst >= 60) {
    const nurses = c.age < 1 && c.parents?.[0] === o.id && o.gender === 'woman' && o.health > 25, food = nurses ? undefined : edible(w, o, c); if (!nurses && !food) break;
    if (food) useUp(w, food); else o.needs.hunger = clamp(o.needs.hunger + 6, 0, 100);
    n.hunger = Math.max(0, n.hunger - 45); n.thirst = 0; o.needs.fatigue = clamp(o.needs.fatigue + 3, 0, 100);
  }
  if (n.hunger < 60 || w.t < c.nextAt) return [];
  c.nextAt = w.t + 180; c.sleeping = false;
  const own = guardians(w, c);
  for (const o of nearby(w, c)) if (o.age >= 6 && rouse(w, o)) { remember(o, w.t, f.cries(c.name), own.includes(o) ? 4 : 2); if (own.includes(o) || grown(o)) o.nextAt = Math.min(o.nextAt, w.t + 2); }
  return [event(w, c, f.cries(c.name), 2)];
}

/* ---------- growing up ---------- */

/** Time passes for the age of somebody: birthdays, the sleep of the small ones, and the end of a long life. */
export function ageing(w: World, p: Person, hours: number): WorldEvent[] {
  const { family: f, doing, cause } = texts(w.language), out: WorldEvent[] = [];
  p.born ??= w.t - (p.age * 365 + ([...p.id + p.name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 11) % 365)) * DAY; p.shaped ??= p.age;
  for (const years = Math.floor((w.t - p.born) / YEAR); p.age < years;) {
    p.age++;
    out.push(event(w, p, p.age === TALKS ? f.speaks(p.name) : p.age === GROWN ? f.grownUp(p.name) : f.birthday(p.name, p.age), p.age === TALKS || p.age === GROWN ? 2 : grown(p) ? 0 : 1));
    remember(p, w.t, f.yourBirthday(p.age), grown(p) && p.age !== GROWN ? 1 : 2.5);
    see(w, p, f.birthday(p.name, p.age), 1.2);
    if (p.age === TALKS) p.nextAt = w.t + 2;
    if (p.age === GROWN) p.elders = w.people.filter((o) => o !== p && grown(o) && o.age - p.age > 3).map((o) => o.id);
  }
  if (infant(p) && !((p.out ?? 0) > w.t)) { p.sleeping = p.needs.fatigue > 55 || (p.sleeping && p.needs.fatigue > 10); p.doing = p.sleeping ? doing.sleeping : f.baby.doing; }
  // Nobody lives for ever. From 70 on it slowly becomes likely.
  if (w.rules.death && p.age >= 70 && random(w) < 1 - Math.exp(-0.00003 * Math.exp(0.095 * p.age) * hours / 8760)) out.push(...hurt(w, p, 1000, cause.age));
  return out;
}
/** Children who are a year older since what they live through last shaped them. */
export const ripe = (w: World) => living(w).filter((p) => p.age >= TALKS && p.age <= GROWN && (p.shaped ?? p.age) < p.age);

/** What somebody can do to bring up a child: how it changes what the child feels for them, and its tension. */
export const WAYS = [['teach', 3, -2], ['praise', 6, -6], ['comfort', 8, -18], ['play', 8, -12], ['scold', -5, 10], ['forbid', -4, 6]] as const;
/** Children who listen to this person. */
export const pupils = (w: World, p: Person) => (p.age < 14 ? [] : present(w, p.placeId).filter((c) => c !== p && !infant(c) && !grown(c) && !c.sleeping && !helpless(w, c) && p.age - c.age >= 5));
