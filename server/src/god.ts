/** Everything the user can change in a running world. */
import { z } from 'zod';
import { loosened } from './actions.ts';
import { afflict, AILS, ailsOf, cure } from './ails.ts';
import { letGo, restore, rouse } from './body.ts';
import { keysOf, type KeySpot, opensBy, putKey, setDoor, shutIn } from './doors.ts';
import { UserError } from './errors.ts';
import { expecting, infant, join, mayCarry, mayLove, parentsOf, part, partnerOf, setParents } from './family.ts';
import { texts } from './i18n/index.ts';
import { SIDES } from './map.ts';
import { addPlace, happen, inventPlace, MOST_PLACES } from './mind.ts';
import { grown, improper, improperOfChild, minors } from './minors.ts';
import type { Sim } from './sim.ts';
import { mine } from './words.ts';
import { addPerson, BONDS, GROUNDS, ITEM_KINDS, living, PACES, type Person, type Place, type WorldEvent, clamp, hurt, newId, person, place, present, relate, remember } from './world.ts';

const s = (max: number) => z.string().trim().min(1).max(max);
const pct = z.number().min(0).max(100);
/** Who belongs to whom. An age is never among what can be changed, so nobody is made older or younger than they are. */
const Family = { gender: z.enum(['man', 'woman']).optional(), parents: z.array(z.string()).max(2).optional(), partner: z.object({ person: z.string(), as: z.enum(BONDS) }).nullable().optional(), /** The month of a pregnancy, or none. */ pregnant: z.number().int().min(1).max(9).nullable().optional(), sterile: z.boolean().optional() };
/** Where the key to a place is. `null`: there is none. */
const Key = z.object({ person: z.string().optional(), place: z.string().optional(), hidden: z.boolean().optional() }).refine((k) => !!k.person !== !!k.place).nullable();
export const Intervention = z.discriminatedUnion('type', [
  z.object({ type: z.literal('event'), text: s(600) }),
  z.object({ type: z.literal('whisper'), person: z.string(), text: s(400) }),
  z.object({ type: z.literal('memory'), person: z.string(), text: s(400) }),
  z.object({ type: z.literal('forget'), person: z.string(), t: z.number(), text: z.string() }),
  z.object({ type: z.literal('person'), person: z.string(), health: pct.optional(), hunger: pct.optional(), thirst: pct.optional(), fatigue: pct.optional(), stress: pct.optional(), placeId: z.string().optional(), character: s(400).optional(), goal: s(300).optional(), secret: s(300).optional(), limits: s(400).optional(), ...Family, /** Everything they are ill with from now on. */ ails: z.array(z.enum(AILS)).max(AILS.length).optional(), /** Unties, unlocks and wakes. */ free: z.literal(true).optional() }),
  z.object({ type: z.literal('kill'), person: z.string(), cause: s(120) }),
  z.object({ type: z.literal('revive'), person: z.string() }),
  z.object({ type: z.literal('item'), name: s(40), kind: z.enum(ITEM_KINDS), qty: z.number().int().min(1).max(999), placeId: z.string().optional(), person: z.string().optional() }),
  z.object({ type: z.literal('removeItem'), item: z.string() }),
  z.object({ type: z.literal('relation'), from: z.string(), to: z.string(), value: z.number().min(-100).max(100), note: z.string().trim().max(200) }),
  z.object({ type: z.literal('arrive'), name: s(24), age: z.number().int().min(0).max(110), role: s(80), character: s(400), goal: s(300), secret: z.string().trim().max(300), limits: z.string().trim().max(400).optional(), ...Family, placeId: z.string() }),
  z.object({ type: z.literal('place'), text: s(600), name: s(40).optional(), ground: z.enum(GROUNDS).optional(), indoor: z.boolean().optional(), size: z.number().int().min(1).max(3).optional(), exits: z.array(z.string()).min(1).max(MOST_PLACES), side: z.enum(SIDES).optional(), /** Nobody wonders about it. */ always: z.boolean(), /** Locked from the start. */ lock: z.object({ key: Key }).optional() }),
  z.object({ type: z.literal('lock'), place: z.string(), locked: z.boolean(), /** Left out, the key stays where it is. */ key: Key.optional() }),
  z.object({ type: z.literal('rules'), needs: z.boolean().optional(), death: z.boolean().optional(), director: z.union([z.literal(0), z.literal(1), z.literal(2)]).optional(), pace: z.enum(PACES).optional(), hungerFactor: z.number().min(0.25).max(4).optional(), endDay: z.number().int().min(1).max(365).nullable().optional(), illness: z.boolean().optional() }),
]);
export type Intervention = z.infer<typeof Intervention>;

/** What the user hears back beyond "done". */
export type Reply = { /** The new place did not fit on the side they wished for. */ elsewhere?: true };

export const intervene = (sim: Sim, a: Intervention) => sim.change<Reply>(async (w, signal) => {
  const events: WorldEvent[] = [], { event: e, memory: mem, doing, newcomer, god: g, family: f } = texts(w.language), result: Reply = {};
  const somewhere = (id: string) => { const o = place(w, id); if (!o) throw new UserError('no_place'); return o; };
  const keyText = (o: Place) => { const k = keysOf(w, o)[0]; return !k ? g.noKey : k.ownerId ? g.keyWith(person(w, k.ownerId)?.name ?? '') : g.keyAt(place(w, k.placeId)?.name ?? '', !!k.hiddenBy); };
  const setLock = (o: Place, locked: boolean, key?: KeySpot | null) => {
    const had = keysOf(w, o).map((k) => ({ name: k.name, p: person(w, k.ownerId) }));
    if (key === null) w.items = w.items.filter((i) => i.opens !== o.id);
    // The dead hold nothing: what they are given lies beside them.
    if (key) { const p = key.person ? need(key.person) : null; if (key.place) somewhere(key.place); const k = putKey(w, o, p && !p.alive ? { place: p.placeId } : key); if (p?.alive && !had.some((x) => x.p === p)) remember(p, w.t, mem.received(k.name), 3); }
    if (key !== undefined) for (const { name, p } of had) if (p?.alive && !keysOf(w, o).some((k) => k.ownerId === p.id)) remember(p, w.t, mem.taken(name), 3);
    // An open door without a key has no lock worth speaking of.
    setDoor(w, o, locked ? 'locked' : keysOf(w, o).length ? 'open' : 'broken');
  };
  const need = (id: string) => { const p = person(w, id); if (!p) throw new UserError('no_person'); return p; };
  // What the user writes keeps to the same limit as everything else. `of`: whose text it is, or whom it is about.
  const decent = (of: (Pick<Person, 'age'> | null)[], ...l: (string | undefined)[]) => { const kids = minors(w).map((k) => k.name); if (l.some((x) => !!x && (improper(x, kids) || (of.some((p) => p && !grown(p)) && improperOfChild(x))))) throw new UserError('minors'); };
  /** Gender, parents and partner. What is impossible changes nothing at all. */
  const belong = (p: Person, x: Pick<Extract<Intervention, { type: 'arrive' }>, 'gender' | 'parents' | 'partner' | 'pregnant' | 'sterile'>, did: string[] = []) => {
    const no = () => { throw new UserError('family', { name: p.name }); };
    if (x.gender && x.gender !== p.gender) { if (p.pregnant) no(); did.push(g.level(g.fields.gender, p.gender ? g.genders[p.gender] : g.unknown, g.genders[x.gender])); p.gender = x.gender; }
    if (x.parents) { x.parents.forEach(need); if (!setParents(w, p, x.parents)) no(); did.push(`${g.fields.parents}: ${parentsOf(w, p).map((o) => o.name).join(', ') || g.none}`); }
    const was = partnerOf(w, p); if (x.partner === null && p.partner) { if (was) part(p, was); delete p.partner; did.push(`${g.fields.partner}: ${g.none}`); }
    if (x.partner) {
      const o = need(x.partner.person), { as } = x.partner; if (!mayLove(w, p, o)) no();
      for (const a of [p, o]) { const b = partnerOf(w, a); if (b && b !== p && b !== o) { part(a, b); remember(b, w.t, f.partsYou(a.name), 5); } }
      join(w, p, o, as); did.push(g.bonds[as](o.name));
      for (const [a, b] of [[p, o], [o, p]] as const) { a.relations[b.id] = { value: Math.max(a.relations[b.id]?.value ?? 0, as === 'couple' ? 55 : 60), note: f.note[as] }; remember(a, w.t, { couple: f.youCouple, engaged: f.youEngaged, married: f.youWed }[as](b.name), 4); }
    }
    if (x.pregnant) { if (!p.alive || !mayCarry(p)) no(); expecting(w, p, x.pregnant); did.push(g.pregnant(x.pregnant)); if (p.pregnant!.known) remember(p, w.t, f.youExpect, 5); } else if (x.pregnant === null && p.pregnant) { delete p.pregnant; did.push(g.notPregnant); }
    if (x.sterile !== undefined) { p.sterile = x.sterile; did.push(x.sterile ? g.sterile : g.fertile); }
  };
  const note = (text: string, actorId: string | null = null, placeId: string | null = null, weight = 1, more: Partial<WorldEvent> = {}) => events.push({ t: w.t, kind: 'god', placeId, actorId, targetId: null, text, weight, ...more });
  const awake = (p: ReturnType<typeof need>) => { if (p.alive && rouse(w, p)) p.nextAt = Math.min(p.nextAt, w.t + 1); };
  switch (a.type) {
    case 'event': events.push(...await happen(w, a.text, 'god', signal)); break;
    case 'whisper': { const p = need(a.person); decent([p], a.text); if (!p.alive) throw new UserError('is_dead', { name: p.name }); const own = mine(a.text, p, w.language); p.urge = { text: own, t: w.t }; p.plan = own.slice(0, 220); delete p.rut; remember(p, w.t, mem.whisper(own), 5); awake(p); note(e.whispered(p.name, a.text), p.id, p.placeId, 2); break; }
    case 'memory': { const p = need(a.person); decent([p], a.text); remember(p, w.t, a.text, 4); note(e.newMemory(p.name, a.text), p.id, p.placeId); break; }
    case 'forget': { const p = need(a.person); p.memories = p.memories.filter((m) => !(m.t === a.t && m.text === a.text)); note(e.forgets(p.name, a.text), p.id, p.placeId); break; }
    case 'person': {
      const p = need(a.person), did: string[] = [], from = place(w, p.placeId); decent([p], a.character, a.goal, a.secret, a.limits); belong(p, a, did);
      if (a.health !== undefined && p.alive) { did.push(g.level(g.fields.health, Math.round(p.health), Math.round(clamp(a.health, 1, 100)))); p.health = clamp(a.health, 1, 100); }
      for (const k of ['hunger', 'thirst', 'fatigue', 'stress'] as const) if (a[k] !== undefined) { did.push(g.level(g.fields[k], Math.round(p.needs[k]), Math.round(a[k]))); p.needs[k] = a[k]; }
      for (const k of ['character', 'goal', 'secret', 'limits'] as const) if (a[k] !== undefined) { did.push(g.text(g.fields[k], a[k])); p[k] = a[k]; }
      if (a.ails && p.alive) { for (const x of ailsOf(p)) if (!a.ails.includes(x)) cure(w, p, x); for (const x of a.ails) afflict(w, p, x, true); did.push(`${g.fields.ails}: ${ailsOf(p).map((x) => texts(w.language).ails[x].name).join(', ') || g.noAils}`); }
      if (a.free && p.alive) { did.push(g.freed); if (from?.locked && shutIn(w, p)) { setDoor(w, from, 'open'); did.push(g.opened(from.name)); } delete p.bound; delete p.locked; delete p.out; delete p.carriedBy; awake(p); }
      if (a.placeId && a.placeId !== p.placeId) {
        const to = somewhere(a.placeId); did.push(g.moved(from?.name ?? '', to.name));
        letGo(w, p); delete p.carriedBy; delete p.locked;
        p.placeId = to.id; remember(p, w.t, mem.moved(to.name), 4); awake(p);
        for (const o of present(w, to.id)) if (o !== p && !o.sleeping) remember(o, w.t, mem.appeared(p.name, to.name), 3);
      }
      // Numbers that were only set are no story.
      if (did.length) note(e.changed(p.name, did.join(', ')), p.id, p.placeId, a.placeId || a.free ? 1 : 0); break;
    }
    case 'kill': { const p = need(a.person); decent([p], a.cause); if (!p.alive) throw new UserError('is_dead', { name: p.name }); note(g.kills(p.name, a.cause), p.id, p.placeId, 0); const { death } = w.rules; w.rules.death = true; events.push(...hurt(w, p, 1000, a.cause)); w.rules.death = death; break; }
    case 'revive': { const p = need(a.person); if (p.alive) throw new UserError('still_alive', { name: p.name }); restore(w, p); Object.assign(p, { alive: true, health: 60, sleeping: false, nextAt: w.t + 1, doing: doing.opensEyes, diedAt: undefined, cause: undefined }); p.needs = { hunger: 40, thirst: 40, fatigue: 30, stress: 70 }; remember(p, w.t, mem.revived, 5);
      for (const o of present(w, p.placeId)) if (o !== p) remember(o, w.t, mem.revivedOther(p.name), 5); note(e.returns(p.name), p.id, p.placeId, 3); break; }
    case 'item': { const what = a.qty > 1 ? `${a.qty}× ${a.name}` : a.name, p = a.person ? need(a.person) : null, o = p ? null : place(w, a.placeId ?? null); decent([p], a.name); if (!p && !o) throw new UserError('no_place'); const opens = opensBy(w, a.name); w.items.push({ id: newId(w, 'i'), name: a.name, kind: a.kind, qty: a.qty, ownerId: p?.id ?? null, placeId: o?.id ?? null, hiddenBy: null, ...(opens && { opens }) });
      if (p) remember(p, w.t, mem.received(what), 3); note(e.itemFor(what, (p ?? o)!.name), p?.id ?? null, o?.id ?? p?.placeId ?? null); break; }
    case 'removeItem': { const i = w.items.find((x) => x.id === a.item); if (!i) throw new UserError('no_item'); const p = person(w, i.ownerId); w.items = w.items.filter((x) => x !== i); if (p?.alive) remember(p, w.t, mem.taken(i.name), 3); note(g.vanishes(i.qty > 1 ? `${i.qty}× ${i.name}` : i.name, (p ?? place(w, i.placeId))?.name ?? ''), p?.id ?? null, i.placeId ?? p?.placeId ?? null); break; }
    case 'relation': { const p = need(a.from), o = need(a.to); decent([p, o], a.note); const cur = p.relations[o.id]?.value ?? 0; relate(w, p, o, 0, a.note); p.relations[o.id]!.value = a.value; note(g.relation(p.name, o.name, Math.round(cur), Math.round(a.value), a.note), p.id, p.placeId, 0, { targetId: o.id, delta: Math.round(a.value - cur) }); break; }
    case 'arrive': {
      const to = somewhere(a.placeId);
      if (w.people.some((p) => p.name === a.name)) throw new UserError('duplicate', { name: a.name });
      const tiny = infant(a), p = addPerson(w, { name: a.name, age: a.age, role: a.role, character: a.character, goal: a.goal, secret: a.secret, ...(a.limits && { limits: a.limits }), voice: tiny ? f.baby.voice : newcomer.voice, placeId: to.id, doing: tiny ? f.baby.doing : newcomer.doing, mood: tiny ? f.baby.mood : newcomer.mood }), { id } = p;
      decent([p], a.name, a.role, a.character, a.goal, a.secret, a.limits); belong(p, a); remember(p, w.t, mem.arrived(to.name), 3);
      for (const o of present(w, to.id)) if (o.id !== id) { remember(o, w.t, mem.newcomer(a.name, a.role), 3); if (!o.sleeping) o.nextAt = Math.min(o.nextAt, w.t + 2); }
      note(e.arrives(a.name, to.name), id, to.id, 3); break;
    }
    case 'place': {
      decent([], a.text, a.name); if (w.places.length >= MOST_PLACES) throw new UserError('places_full');
      if (a.name && w.places.some((o) => o.name.toLowerCase() === a.name!.toLowerCase())) throw new UserError('duplicate', { name: a.name });
      const next = [...new Set(a.exits)].map(somewhere), set = Object.fromEntries((['name', 'ground', 'indoor', 'size'] as const).flatMap((k) => (a[k] === undefined ? [] : [[k, a[k]]])));
      const site = await inventPlace(w, a.text, set, next, a.always, signal), { place: o, there } = addPlace(w, site, next, a.side, set), beside = next.map((x) => x.name).join(', ');
      if (!there) result.elsewhere = true;
      if (a.lock) setLock(o, true, a.lock.key);
      if (a.always) delete o.since;
      if (a.always) for (const p of living(w)) remember(p, w.t, mem.knownPlace(o.name, beside, o.description), 2);
      // Whoever is next to it sees it happen and thinks about it soon.
      else for (const x of next) present(w, x.id).filter((p) => !p.sleeping).forEach((p, i) => { remember(p, w.t, `${mem.placeAppears(o.name, x.name)} ${site.notice ?? ''}`.trim(), 4); p.nextAt = Math.min(p.nextAt, w.t + 1 + i); });
      note([g.newPlace(o.name, beside, a.always), ...(a.lock ? [g.locked(keyText(o))] : []), a.always ? o.description : site.notice ?? ''].filter(Boolean).join(' '), null, o.id, a.always ? 0 : 3); break;
    }
    case 'lock': {
      const o = somewhere(a.place), was = !!o.locked; setLock(o, a.locked, a.key);
      if (was !== a.locked) for (const p of present(w, o.id)) if (!p.sleeping) { remember(p, w.t, (a.locked ? mem.lockedOutside : mem.unlockedOutside)(o.name), 3); p.nextAt = Math.min(p.nextAt, w.t + 2); }
      note(a.locked ? g.locks(o.name, keyText(o)) : g.unlocks(o.name, keysOf(w, o).length ? keyText(o) : ''), null, o.id); break;
    }
    case 'rules': {
      const did: string[] = [], r = w.rules, on = (v: boolean) => (v ? g.on : g.off);
      if (a.pace !== undefined && a.pace !== r.pace) did.push(g.level(g.rules.pace, g.paces[r.pace], g.paces[a.pace]));
      if (a.director !== undefined && a.director !== r.director) did.push(g.level(g.rules.director, g.directors[r.director]!, g.directors[a.director]!));
      for (const k of ['needs', 'death', 'illness'] as const) if (a[k] !== undefined && a[k] !== (r[k] ?? true)) did.push(g.level(g.rules[k], on(r[k] ?? true), on(a[k])));
      if (a.hungerFactor !== undefined && a.hungerFactor !== r.hungerFactor) did.push(g.level(g.rules.hungerFactor, r.hungerFactor, a.hungerFactor));
      if (a.endDay !== undefined && a.endDay !== r.endDay) did.push(g.level(g.rules.endDay, r.endDay ?? g.never, a.endDay ?? g.never));
      const { type: _, ...rest } = a; Object.assign(r, rest); if (did.length) note(g.ruled(did.join(', ')), null, null, 0); break;
    }
  }
  loosened(w, null);
  return { events, result };
});
