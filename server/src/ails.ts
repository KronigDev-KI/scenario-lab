/** Illness and mishaps of everyday life. They come by themselves, more often with age, and some of them kill. Plain rules, no model calls. */
import { nerve } from './body.ts';
import { childrenOf } from './family.ts';
import { texts } from './i18n/index.ts';
import { clamp, hurt, living, type Person, place, random, remember, type World, type WorldEvent } from './world.ts';

export const AILS = ['cold', 'flu', 'stomach', 'pneumonia', 'fracture', 'heart_attack', 'stroke', 'cancer', 'dementia', 'depression', 'heart_defect', 'asthma'] as const;
export type AilId = (typeof AILS)[number];
/** `until` is missing for what stays. `harm`: health it takes per hour. */
export type Ail = { what: AilId; since: number; until?: number; harm?: number };

// The world imports this file, so its own DAY is not there yet when this line runs.
const DAY = 1440, NEVER = () => 0;
type Kind = { /** How often a year, by age. */ yearly: (age: number) => number; /** How many days it lasts, or nothing if it stays. */ days?: [number, number]; /** Health it takes in all. */ harm?: (age: number) => number; /** The chance that it kills at once. */ sudden?: number; /** How much faster somebody tires. */ tires: number; /** The chance a day to pass it on to somebody in the same place. */ catching?: number; /** Nothing that medicine at hand could do. */ lasting?: true; /** Others see it. */ shows?: true };
const KINDS: Record<AilId, Kind> = {
  cold: { yearly: (a) => (a < 7 ? 5 : 2), days: [4, 9], tires: 1.15, catching: 0.15, shows: true },
  flu: { yearly: () => 0.12, days: [6, 11], harm: (a) => (a < 1 || a >= 75 ? 45 : 18), tires: 1.6, catching: 0.2, shows: true },
  stomach: { yearly: () => 0.4, days: [1, 4], harm: (a) => (a < 2 ? 30 : 10), tires: 1.4, catching: 0.2, shows: true },
  pneumonia: { yearly: (a) => (a < 2 || a >= 65 ? 0.02 : 0.003), days: [10, 20], harm: (a) => (a < 2 ? 65 : a >= 70 ? 85 : 45), tires: 1.7, shows: true },
  fracture: { yearly: (a) => (a < 2 ? 0 : a >= 70 ? 0.03 : 0.012), days: [35, 60], harm: (a) => (a >= 80 ? 40 : 15), tires: 1.2, shows: true },
  heart_attack: { yearly: (a) => (a < 35 ? 0 : 0.0001 * Math.exp(0.09 * (a - 35))), days: [10, 25], harm: () => 50, sudden: 0.35, tires: 1.5, shows: true },
  stroke: { yearly: (a) => (a < 35 ? 0 : 0.00007 * Math.exp(0.1 * (a - 35))), days: [20, 60], harm: () => 45, sudden: 0.25, tires: 1.5, shows: true },
  cancer: { yearly: (a) => (a < 30 ? 0.0002 : 0.0004 * Math.exp(0.07 * (a - 30))), days: [240, 400], harm: () => 50, tires: 1.5, lasting: true },
  dementia: { yearly: (a) => (a < 65 ? 0 : 0.005 * Math.exp(0.13 * (a - 65))), tires: 1.1, lasting: true },
  depression: { yearly: (a) => (a < 13 ? 0 : 0.03), days: [60, 240], tires: 1.4, lasting: true },
  heart_defect: { yearly: NEVER, tires: 1.25, lasting: true },
  asthma: { yearly: NEVER, tires: 1.1, lasting: true },
};
const between = (w: World, [a, b]: [number, number]) => a + random(w) * (b - a);

export const has = (p: Person, what: AilId) => !!p.ails?.some((a) => a.what === what);
export const ailsOf = (p: Person) => (p.ails ?? []).map((a) => a.what);
/** Whether others see that somebody is ill. */
export const looksIll = (p: Person) => ailsOf(p).some((x) => KINDS[x].shows);
/** How much faster somebody tires with what they have. */
export const weary = (p: Person) => Math.max(1, ...ailsOf(p).map((x) => KINDS[x].tires));
/** Care and medicine help against everything that passes. */
export const ease = (p: Person, rest: number) => { for (const a of p.ails ?? []) if (a.harm && !KINDS[a.what].lasting) a.harm *= rest; };

/** Somebody falls ill. `quiet`: it has been there all along, or the user says so, and nobody is told of a moment. */
export function afflict(w: World, p: Person, what: AilId, quiet = false): WorldEvent[] {
  if (!p.alive || has(p, what)) return [];
  const k = KINDS[what], t = texts(w.language).ails[what], log = (text: string, weight: number): WorldEvent => ({ t: w.t, kind: 'action', placeId: p.placeId, actorId: p.id, targetId: null, text, weight }), out: WorldEvent[] = [];
  let days = k.days && between(w, k.days), harm = k.harm?.(p.age) ?? 0;
  // Every second cancer is found too late.
  if (what === 'cancer' && random(w) < 0.5) { days = between(w, [300, 1100]); harm = 150; }
  (p.ails ??= []).push({ what, since: w.t, ...(days && { until: w.t + Math.round(days * DAY) }), ...(harm && days && { harm: harm / days / 24 }) });
  (p.had ??= {})[what] = w.t;
  const small = what === 'cold' || what === 'stomach';
  if (!quiet) out.push(log(t.falls(p.name), small ? 1 : 2));
  remember(p, w.t, t.you, small ? 1 : 4);
  if (!small && !quiet) { p.needs.stress = clamp(p.needs.stress + 20 * nerve(p), 0, 100); if (!p.sleeping) p.nextAt = Math.min(p.nextAt, w.t + 2); for (const o of living(w)) if (o !== p && o.placeId === p.placeId && !o.sleeping && k.shows) { remember(o, w.t, t.falls(p.name), 3); if (k.sudden) o.nextAt = Math.min(o.nextAt, w.t + 1); } }
  if (!quiet && k.sudden && w.rules.death && random(w) < k.sudden) out.push(...hurt(w, p, 1000, t.cause));
  return out;
}
/** It is over, by itself or because the user says so. */
export function cure(w: World, p: Person, what: AilId) { const had = has(p, what); p.ails = p.ails?.filter((a) => a.what !== what); if (!p.ails?.length) delete p.ails; if (had) remember(p, w.t, texts(w.language).ails[what].over, 2); }

/** Somebody close has died not long ago, or a child was born. */
const shaken = (w: World, p: Person) => (w.people.some((o) => !o.alive && w.t - (o.diedAt ?? 0) < 90 * DAY && (p.relations[o.id]?.value ?? 0) >= 60 && p.knows?.[o.id] !== undefined) ? 10 : 1) * (p.gender === 'woman' && childrenOf(w, p).some((c) => c.born !== undefined && w.t - c.born < 120 * DAY && c.parents?.[0] === p.id) ? 12 : 1);
const daily = (w: World, p: Person, what: AilId) => {
  const k = KINDS[what], last = p.had?.[what]; if (has(p, what) || (last !== undefined && w.t - last < 60 * DAY)) return 0;
  return k.yearly(p.age) / 365 * (what === 'depression' ? shaken(w, p) : what === 'pneumonia' && (p.health < 50 || has(p, 'flu')) ? 5 : what === 'heart_attack' && has(p, 'heart_defect') ? 8 : 1)
    + (k.catching && living(w).some((o) => o !== p && o.placeId === p.placeId && has(o, what)) ? k.catching : 0);
};

/** Time passes for the illnesses somebody has, and once a day it may be that they fall ill. */
export function ailing(w: World, p: Person, since: number): WorldEvent[] {
  const out: WorldEvent[] = [], t = texts(w.language).ails;
  // Whoever dies of a stomach bug in the middle of cancer has died of cancer.
  const worst = (p.ails ?? []).filter((a) => a.harm).sort((a, b) => b.harm! * (w.t - b.since) - a.harm! * (w.t - a.since))[0]?.what;
  for (const a of [...p.ails ?? []]) {
    const hours = Math.max(0, Math.min(w.t, a.until ?? w.t) - Math.max(since, a.since)) / 60;
    if (a.harm && hours) out.push(...hurt(w, p, a.harm * hours, t[worst!].cause)); if (!p.alive) return out;
    if (a.what === 'depression') p.needs.stress = Math.max(p.needs.stress, 45);
    if (a.until !== undefined && a.until <= w.t) { cure(w, p, a.what); if (a.what !== 'cold' && a.what !== 'stomach') out.push({ t: w.t, kind: 'action', placeId: p.placeId, actorId: p.id, targetId: null, text: t[a.what].ends(p.name), weight: 1 }); }
  }
  if (w.rules.illness === false || Math.floor(since / DAY) === Math.floor(w.t / DAY)) return out;
  let luck = random(w);
  for (const what of AILS) { const c = daily(w, p, what); if (luck < c) return [...out, ...afflict(w, p, what)]; luck -= c; }
  return out;
}
/** What a child brings with it into the world. */
export function inborn(w: World, c: Person): WorldEvent[] {
  if (w.rules.illness === false) return [];
  const luck = random(w), what = luck < 0.01 ? 'heart_defect' as const : luck < 0.05 ? 'asthma' as const : null; if (!what) return [];
  afflict(w, c, what, true); const t = texts(w.language).ails[what];
  if (what === 'heart_defect' && random(w) < 0.3) { const a = c.ails!.find((x) => x.what === what)!; a.until = w.t + 120 * DAY; a.harm = 130 / 120 / 24; }
  for (const id of c.parents ?? []) { const o = w.people.find((x) => x.id === id); if (o?.alive) remember(o, w.t, t.falls(c.name), 4); }
  return [{ t: w.t, kind: 'action', placeId: place(w, c.placeId)?.id ?? null, actorId: c.id, targetId: null, text: t.falls(c.name), weight: 2 }];
}
