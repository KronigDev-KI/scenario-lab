/** A stretch of time that nobody decides in. Only the user asks for one. The rules run day by day, the model tells afterwards how people lived. */
import { ailing } from './ails.ts';
import { bury, human, lockedIn, rot, spoiled } from './body.ts';
import { hasKey } from './doors.ts';
import { UserError } from './errors.ts';
import { adopt, ageing, carrying, conceiveDuring, endPregnancy, guardians, infant, partnerOf, YEAR } from './family.ts';
import { texts } from './i18n/index.ts';
import { grown } from './minors.ts';
import { clamp, DAY, illness, type ItemKind, living, place, random, useUp, type World, type WorldEvent } from './world.ts';

/** The longest jump, in minutes. */
export const LONGEST = 60 * YEAR;
/** The model tells a jump in parts, one for every two months it has begun and at most twelve. */
export const parts = (minutes: number) => clamp(Math.ceil(minutes / (60 * DAY)), 1, 12);

/** Nobody stays tied up, unconscious or dying for years. What is at stake right now has to be lived through. */
export function ready(w: World) {
  const held = living(w).find((p) => p.bound || lockedIn(p) || (p.out ?? 0) > w.t || (p.ill ?? []).reduce((a, i) => a + i.harm * Math.max(0, i.until - Math.max(w.t, i.from)) / 60, 0) >= p.health - 5);
  if (held) throw new UserError('jump_stuck', { name: held.name });
  if (w.traps?.some((x) => x.at !== undefined)) throw new UserError('jump_trap');
  if (!living(w).some((p) => !infant(p))) throw new UserError('nobody_left');
}

/** At most one day of it. `stop` says why the jump has to end here. People fall ill and die meanwhile, and that does not end it. */
export function pass(w: World, to: number): { events: WorldEvent[]; stop?: string } {
  const since = w.t, hours = (to - since) / 60, { stops, buries } = texts(w.language).jump, events: WorldEvent[] = []; let stop: string | undefined;
  rot(w, hours); w.t = to;
  for (const p of living(w)) {
    if (!p.alive) continue;
    const knew = p.pregnant?.known; events.push(...ageing(w, p, hours), ...carrying(w, p, hours)); if (!p.alive) continue;
    // Whoever wanted no child may end it. The others decide that for themselves once time runs again.
    if (!knew && p.pregnant?.known && (p.pregnant.forced || partnerOf(w, p)?.partner?.child === false) && random(w) < 0.4) events.push(...endPregnancy(w, p));
    // A cold is nothing to tell of when years go by.
    events.push(...illness(w, p, since)); if (p.alive) events.push(...ailing(w, p, since).map((e) => (e.weight > 1 ? e : { ...e, weight: 0 })));
    if (p.alive && !p.ill && !p.ails?.some((a) => a.harm)) p.health = clamp(p.health + 0.5 * hours, 0, 100);
  }
  const adults = living(w).filter(grown);
  // Nobody leaves the dead lying about for months, or a child alone.
  if (adults.length) for (const x of w.people) if (!x.alive && w.t - (x.diedAt ?? 0) >= DAY) { const where = bury(w, x); if (where) events.push({ t: w.t, kind: 'action', placeId: x.placeId, actorId: null, targetId: x.id, text: buries(x.name, where), weight: 2 }); }
  for (const c of living(w)) if (!grown(c) && adults.length && !guardians(w, c).length) events.push(...adopt(w, adults.sort((a, b) => (b.relations[c.id]?.value ?? 0) - (a.relations[c.id]?.value ?? 0))[0]!, c));
  conceiveDuring(w, hours);
  if (w.rules.needs) for (const kind of ['food', 'drink'] as const) if (!feed(w, kind, hours)) stop ??= stops.supplies;
  return { events, ...(stop && { stop }) };
}
/** Everybody eats and drinks twice a day from what there is, together. False if it does not last. */
function feed(w: World, kind: ItemKind, hours: number): boolean {
  const eaters = living(w).reduce((a, p) => a + (p.age < 1 ? 0 : p.age < 7 ? 0.5 : 1), 0), stock = w.items.filter((i) => i.kind === kind && i.qty > 0 && !i.hiddenBy && !human(i) && !spoiled(i) && !i.taint && (!i.placeId || !place(w, i.placeId)?.locked || living(w).some((p) => hasKey(w, p, place(w, i.placeId)!))));
  let need = Math.floor(eaters * 2 * w.rules.hungerFactor * hours / 24 + random(w));
  for (const i of stock) { const n = Math.min(need, i.qty); if (n > 0) useUp(w, i, n); need -= n; }
  return need <= 0;
}
/** Life goes on in the present: rested, fed, and with a moment to look around. */
export function land(w: World) {
  const { doing } = texts(w.language);
  living(w).forEach((p, i) => {
    p.sleeping = false; delete p.out; delete p.carriedBy; p.doing = doing.standing; p.nextAt = w.t + 1 + (i % 5);
    p.needs = { hunger: 25, thirst: 25, fatigue: 20, stress: Math.min(p.needs.stress, 30) };
  });
  w.lastDirectorAt = w.t; for (const o of w.places) { o.talk = 0; o.quietUntil = 0; }
}
