/** Everything the user can change in a running world. */
import { z } from 'zod';
import { loosened } from './actions.ts';
import { letGo, restore, rouse } from './body.ts';
import { UserError } from './errors.ts';
import { texts } from './i18n/index.ts';
import { happen } from './mind.ts';
import type { Sim } from './sim.ts';
import { ITEM_KINDS, PACES, type WorldEvent, clamp, hurt, newId, person, place, present, relate, remember } from './world.ts';

const s = (max: number) => z.string().trim().min(1).max(max);
const pct = z.number().min(0).max(100);
export const Intervention = z.discriminatedUnion('type', [
  z.object({ type: z.literal('event'), text: s(600) }),
  z.object({ type: z.literal('whisper'), person: z.string(), text: s(400) }),
  z.object({ type: z.literal('memory'), person: z.string(), text: s(400) }),
  z.object({ type: z.literal('forget'), person: z.string(), t: z.number(), text: z.string() }),
  z.object({ type: z.literal('person'), person: z.string(), health: pct.optional(), hunger: pct.optional(), thirst: pct.optional(), fatigue: pct.optional(), stress: pct.optional(), placeId: z.string().optional(), character: s(400).optional(), goal: s(300).optional(), secret: s(300).optional(), limits: s(400).optional(), /** Unties, unlocks and wakes. */ free: z.literal(true).optional() }),
  z.object({ type: z.literal('kill'), person: z.string(), cause: s(120) }),
  z.object({ type: z.literal('revive'), person: z.string() }),
  z.object({ type: z.literal('item'), name: s(40), kind: z.enum(ITEM_KINDS), qty: z.number().int().min(1).max(999), placeId: z.string().optional(), person: z.string().optional() }),
  z.object({ type: z.literal('removeItem'), item: z.string() }),
  z.object({ type: z.literal('relation'), from: z.string(), to: z.string(), value: z.number().min(-100).max(100), note: z.string().trim().max(200) }),
  z.object({ type: z.literal('arrive'), name: s(24), age: z.number().int().min(18).max(110), role: s(80), character: s(400), goal: s(300), secret: z.string().trim().max(300), limits: z.string().trim().max(400).optional(), placeId: z.string() }),
  z.object({ type: z.literal('rules'), needs: z.boolean().optional(), death: z.boolean().optional(), director: z.union([z.literal(0), z.literal(1), z.literal(2)]).optional(), pace: z.enum(PACES).optional(), hungerFactor: z.number().min(0.25).max(4).optional(), endDay: z.number().int().min(1).max(365).nullable().optional() }),
]);
export type Intervention = z.infer<typeof Intervention>;

export const intervene = (sim: Sim, a: Intervention) => sim.change(async (w, signal) => {
  const events: WorldEvent[] = [], { event: e, memory: mem, doing, newcomer } = texts(w.language);
  const need = (id: string) => { const p = person(w, id); if (!p) throw new UserError('no_person'); return p; };
  const note = (text: string, actorId: string | null = null, placeId: string | null = null, weight = 1) => events.push({ t: w.t, kind: 'god', placeId, actorId, targetId: null, text, weight });
  const awake = (p: ReturnType<typeof need>) => { if (p.alive && rouse(w, p)) p.nextAt = Math.min(p.nextAt, w.t + 1); };
  switch (a.type) {
    case 'event': events.push(...await happen(w, a.text, 'god', signal)); break;
    case 'whisper': { const p = need(a.person); if (!p.alive) throw new UserError('is_dead', { name: p.name }); remember(p, w.t, mem.whisper(a.text), 5); awake(p); note(e.whispered(p.name, a.text), p.id, p.placeId, 2); break; }
    case 'memory': { const p = need(a.person); remember(p, w.t, a.text, 4); note(e.newMemory(p.name, a.text), p.id, p.placeId); break; }
    case 'forget': { const p = need(a.person); p.memories = p.memories.filter((m) => !(m.t === a.t && m.text === a.text)); note(e.forgets(p.name, a.text), p.id, p.placeId); break; }
    case 'person': {
      const p = need(a.person);
      for (const k of ['hunger', 'thirst', 'fatigue', 'stress'] as const) if (a[k] !== undefined) p.needs[k] = a[k];
      if (a.health !== undefined && p.alive) p.health = clamp(a.health, 1, 100);
      for (const k of ['character', 'goal', 'secret', 'limits'] as const) if (a[k] !== undefined) p[k] = a[k];
      if (a.free && p.alive) { delete p.bound; delete p.locked; delete p.out; delete p.carriedBy; awake(p); }
      if (a.placeId && a.placeId !== p.placeId) {
        const to = place(w, a.placeId); if (!to) throw new UserError('no_place');
        letGo(w, p); delete p.carriedBy; delete p.locked;
        p.placeId = to.id; remember(p, w.t, mem.moved(to.name), 4); awake(p);
        for (const o of present(w, to.id)) if (o !== p && !o.sleeping) remember(o, w.t, mem.appeared(p.name, to.name), 3);
      }
      note(e.changed(p.name), p.id, p.placeId); break;
    }
    case 'kill': { const p = need(a.person); const { death } = w.rules; w.rules.death = true; events.push(...hurt(w, p, 1000, a.cause)); w.rules.death = death; break; }
    case 'revive': { const p = need(a.person); if (p.alive) throw new UserError('still_alive', { name: p.name }); restore(w, p); Object.assign(p, { alive: true, health: 60, sleeping: false, nextAt: w.t + 1, doing: doing.opensEyes, diedAt: undefined, cause: undefined }); p.needs = { hunger: 40, thirst: 40, fatigue: 30, stress: 70 }; remember(p, w.t, mem.revived, 5);
      for (const o of present(w, p.placeId)) if (o !== p) remember(o, w.t, mem.revivedOther(p.name), 5); note(e.returns(p.name), p.id, p.placeId, 3); break; }
    case 'item': { const what = a.qty > 1 ? `${a.qty}× ${a.name}` : a.name, p = a.person ? need(a.person) : null, o = p ? null : place(w, a.placeId ?? null); if (!p && !o) throw new UserError('no_place'); w.items.push({ id: newId(w, 'i'), name: a.name, kind: a.kind, qty: a.qty, ownerId: p?.id ?? null, placeId: o?.id ?? null, hiddenBy: null });
      if (p) remember(p, w.t, mem.received(what), 3); note(e.itemFor(what, (p ?? o)!.name), p?.id ?? null, o?.id ?? p?.placeId ?? null); break; }
    case 'removeItem': { const i = w.items.find((x) => x.id === a.item); if (!i) throw new UserError('no_item'); w.items = w.items.filter((x) => x !== i); note(e.vanishes(i.name), null, i.placeId); break; }
    case 'relation': { const p = need(a.from), o = need(a.to); const cur = p.relations[o.id]?.value ?? 0; relate(w, p, o, 0, a.note); p.relations[o.id]!.value = a.value; events.push({ t: w.t, kind: 'relation', placeId: p.placeId, actorId: p.id, targetId: o.id, text: a.note || e.relationSet, delta: Math.round(a.value - cur), weight: 1 }); break; }
    case 'arrive': {
      const to = place(w, a.placeId); if (!to) throw new UserError('no_place');
      if (w.people.some((p) => p.name === a.name)) throw new UserError('duplicate', { name: a.name });
      const id = newId(w, 'p');
      w.people.push({ id, name: a.name, age: a.age, role: a.role, character: a.character, goal: a.goal, secret: a.secret, ...(a.limits && { limits: a.limits }), voice: newcomer.voice, color: w.people.length, placeId: to.id, needs: { hunger: 25, thirst: 25, fatigue: 15, stress: 30 }, health: 100, alive: true, sleeping: false, nextAt: w.t + 1, doing: newcomer.doing, mood: newcomer.mood, plan: '', self: '', memories: [{ t: w.t, text: mem.arrived(to.name), weight: 3 }], relations: {}, reflectedAt: w.t, logFrom: 0, turn: 0, knows: {}, seen: {} });
      for (const o of present(w, to.id)) if (o.id !== id) { remember(o, w.t, mem.newcomer(a.name, a.role), 3); if (!o.sleeping) o.nextAt = Math.min(o.nextAt, w.t + 2); }
      note(e.arrives(a.name, to.name), id, to.id, 3); break;
    }
    case 'rules': { const { type: _, ...r } = a; Object.assign(w.rules, r); note(e.rules, null, null, 0); break; }
  }
  loosened(w, null);
  return { events };
});
