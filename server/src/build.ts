/** Turn a scenario draft into a running world. */
import { z } from 'zod';
import { putKey } from './doors.ts';
import { LANGUAGES, texts } from './i18n/index.ts';
import { layout, SETTINGS } from './map.ts';
import { GROUNDS, ITEM_KINDS, PACES, PROPS, type World, connect, newId } from './world.ts';

const s = (max: number) => z.string().trim().max(max);
/** Address of a model server that only one world uses. */
export const ModelUrl = s(500).refine((v) => { const u = URL.canParse(v) ? new URL(v) : null; return !!u && /^https?:$/.test(u.protocol) && !u.search && !u.hash; }, 'model_url');
export const DraftSchema = z.object({
  language: z.enum(LANGUAGES),
  title: s(80).min(1), premise: s(2000).min(1), tone: s(200), startMinute: z.number().int().min(0).max(1439), setting: z.enum(SETTINGS).optional(),
  rules: z.object({ needs: z.boolean(), death: z.boolean(), director: z.union([z.literal(0), z.literal(1), z.literal(2)]), pace: z.enum(PACES), hungerFactor: z.number().min(0.25).max(4), endDay: z.number().int().min(1).max(365).nullable() }),
  places: z.array(z.object({ name: s(40).min(1), description: s(400), indoor: z.boolean(), ground: z.enum(GROUNDS), size: z.number().int().min(1).max(3), props: z.array(z.enum(PROPS)).max(16), exits: z.array(s(40)), facts: z.array(s(200)),
    /** Locked at the start. The key is with a person, at a place, or there is none. */
    lock: z.object({ key: z.object({ person: s(24).optional(), place: s(40).optional(), hidden: z.boolean().optional() }).nullable() }).optional() })).min(1).max(16),
  people: z.array(z.object({ name: s(24).min(1), age: z.number().int().min(18).max(110), role: s(80), character: s(400), goal: s(300), secret: s(300), limits: s(400).optional(), voice: s(200), place: s(40) })).min(1).max(24),
  items: z.array(z.object({ name: s(40).min(1), kind: z.enum(ITEM_KINDS), qty: z.number().int().min(1).max(999), place: s(40), hidden: z.boolean() })).max(80),
  modelUrl: ModelUrl.optional(),
  relations: z.array(z.object({ from: s(24), to: s(24), value: z.number().min(-100).max(100), note: s(200) })).max(300),
}).superRefine((d, c) => {
  for (const [key, list] of [['people', d.people], ['places', d.places]] as const) {
    const names = list.map((x) => x.name);
    names.forEach((n, i) => { if (names.indexOf(n) !== i) c.addIssue({ code: 'custom', path: [key, i, 'name'], message: 'duplicate', params: { name: n } }); });
  }
});
export type DraftInput = z.infer<typeof DraftSchema>;

export function build(d: DraftInput, seed = Math.floor(Math.random() * 2 ** 31)): World {
  const w: World = { language: d.language, t: 0, startMinute: d.startMinute, seed, premise: d.premise, tone: d.tone, rules: d.rules, ...(d.setting && { setting: d.setting }), people: [], places: [], items: [], nextId: 1, lastDirectorAt: 0, lastChapterAt: 0 };
  for (const p of d.places) w.places.push({ id: newId(w, 'o'), name: p.name, description: p.description, indoor: p.indoor, ground: p.ground, x: 0, y: 0, w: 5, h: 4, props: p.props, exits: [], facts: p.facts, talk: 0, quietUntil: 0 });
  const at = (n: string) => (w.places.find((p) => p.name === n) ?? w.places[0]!).id;
  for (const p of d.places) for (const e of p.exits) if (w.places.some((x) => x.name === e)) connect(w, at(p.name), at(e));
  layout(w.places, d.places.map((p) => p.size));
  d.people.forEach((p, i) => w.people.push({
    id: newId(w, 'p'), name: p.name, age: p.age, role: p.role, character: p.character, goal: p.goal, secret: p.secret, ...(p.limits && { limits: p.limits }), voice: p.voice, color: i, placeId: at(p.place),
    needs: { hunger: 25, thirst: 25, fatigue: 15, stress: 30 }, health: 100, alive: true, sleeping: false, nextAt: 1 + (i % 5), ...texts(d.language).start, plan: '', self: '', memories: [], relations: {}, reflectedAt: 0, logFrom: 0, turn: 0, knows: {}, seen: {},
  }));
  for (const i of d.items) w.items.push({ id: newId(w, 'i'), name: i.name, kind: i.kind, qty: i.qty, placeId: at(i.place), ownerId: null, hiddenBy: i.hidden ? 'world' : null });
  for (const p of d.places) if (p.lock) {
    const o = w.places.find((x) => x.name === p.name)!, { key } = p.lock, holder = key?.person && w.people.find((x) => x.name === key.person); o.locked = true;
    if (key) putKey(w, o, holder ? { person: holder.id } : { place: at(key.place ?? ''), hidden: key.hidden });
  }
  for (const r of d.relations) { const a = w.people.find((p) => p.name === r.from), b = w.people.find((p) => p.name === r.to); if (a && b && a !== b) a.relations[b.id] = { value: r.value, note: r.note }; }
  return w;
}
