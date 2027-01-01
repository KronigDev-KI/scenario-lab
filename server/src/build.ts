/** Turn a scenario draft into a running world. */
import { z } from 'zod';
import { putKey } from './doors.ts';
import { APART, expecting, infant, join, kin, mayCarry, sameBlood, setParents } from './family.ts';
import { LANGUAGES, texts } from './i18n/index.ts';
import { layout, SETTINGS } from './map.ts';
import { grown, improper, improperOfChild } from './minors.ts';
import { addPerson, BONDS, GROUNDS, ITEM_KINDS, PACES, PROPS, type World, connect, newId } from './world.ts';

const s = (max: number) => z.string().trim().max(max);
/** Address of a model server that only one world uses. */
export const ModelUrl = s(500).refine((v) => { const u = URL.canParse(v) ? new URL(v) : null; return !!u && /^https?:$/.test(u.protocol) && !u.search && !u.hash; }, 'model_url');
export const DraftSchema = z.object({
  language: z.enum(LANGUAGES),
  title: s(80).min(1), premise: s(2000).min(1), tone: s(200), startMinute: z.number().int().min(0).max(1439), setting: z.enum(SETTINGS).optional(),
  rules: z.object({ needs: z.boolean(), death: z.boolean(), director: z.union([z.literal(0), z.literal(1), z.literal(2)]), pace: z.enum(PACES), hungerFactor: z.number().min(0.25).max(4), endDay: z.number().int().min(1).max(365).nullable(), illness: z.boolean().optional() }),
  places: z.array(z.object({ name: s(40).min(1), description: s(400), indoor: z.boolean(), ground: z.enum(GROUNDS), size: z.number().int().min(1).max(3), props: z.array(z.enum(PROPS)).max(16), exits: z.array(s(40)), facts: z.array(s(200)),
    /** Locked at the start. The key is with a person, at a place, or there is none. */
    lock: z.object({ key: z.object({ person: s(24).optional(), place: s(40).optional(), hidden: z.boolean().optional() }).nullable() }).optional() })).min(1).max(16),
  people: z.array(z.object({ name: s(24).min(1), age: z.number().int().min(0).max(110), gender: z.enum(['man', 'woman']).optional(), role: s(80), character: s(400), goal: s(300), secret: s(300), limits: s(400).optional(), voice: s(200), place: s(40),
    /** By name. It is enough if one of a couple says so. */
    parents: z.array(s(24)).max(2).optional(), partner: z.object({ name: s(24), as: z.enum(BONDS) }).optional(), /** The month of a pregnancy. */ pregnant: z.number().int().min(1).max(9).optional(), sterile: z.boolean().optional() })).min(1).max(24),
  items: z.array(z.object({ name: s(40).min(1), kind: z.enum(ITEM_KINDS), qty: z.number().int().min(1).max(999), place: s(40), hidden: z.boolean() })).max(80),
  modelUrl: ModelUrl.optional(),
  relations: z.array(z.object({ from: s(24), to: s(24), value: z.number().min(-100).max(100), note: s(200) })).max(300),
}).superRefine((d, c) => {
  for (const [key, list] of [['people', d.people], ['places', d.places]] as const) {
    const names = list.map((x) => x.name);
    names.forEach((n, i) => { if (names.indexOf(n) !== i) c.addIssue({ code: 'custom', path: [key, i, 'name'], message: 'duplicate', params: { name: n } }); });
  }
  const who = (n: string) => d.people.find((p) => p.name === n), no = (message: string, path: (string | number)[], name?: string) => c.addIssue({ code: 'custom', path, message, ...(name && { params: { name } }) });
  if (d.people.every(infant)) no('nobody_left', ['people']);
  d.people.forEach((p, i) => {
    if (p.parents?.some((n, k, l) => { const o = who(n); return !o || l.indexOf(n) !== k || o.age - p.age < APART; })) no('family', ['people', i, 'parents'], p.name);
    if (p.pregnant && !mayCarry(p)) no('family', ['people', i, 'pregnant'], p.name);
    const o = p.partner && who(p.partner.name);
    if (p.partner && (!o || !grown(p) || !grown(o) || (o.partner && o.partner.name !== p.name) || d.people.some((x) => x !== p && x.partner?.name === o.name) || sameBlood(d.people, p.name, o.name))) no('family', ['people', i, 'partner'], p.name);
  });
  // No draft puts a child next to anything sexual or romantic, whoever wrote it.
  const kids = d.people.filter((p) => !grown(p)).map((p) => p.name), bad = (...l: (string | undefined)[]) => l.some((x) => !!x && improper(x, kids)), ofChild = (...l: (string | undefined)[]) => l.some((x) => !!x && improperOfChild(x));
  d.people.forEach((p, i) => { if ((grown(p) ? bad : ofChild)(p.role, p.character, p.goal, p.secret, p.limits, p.voice)) no('minors', ['people', i]); });
  d.relations.forEach((r, i) => { if ((kids.includes(r.from) || kids.includes(r.to) ? ofChild : bad)(r.note)) no('minors', ['relations', i]); });
  if (bad(d.title, d.premise, d.tone, ...d.places.flatMap((o) => [o.name, o.description, ...o.facts]), ...d.items.map((o) => o.name))) no('minors', ['premise']);
});
export type DraftInput = z.infer<typeof DraftSchema>;

export function build(d: DraftInput, seed = Math.floor(Math.random() * 2 ** 31)): World {
  const w: World = { language: d.language, t: 0, startMinute: d.startMinute, seed, premise: d.premise, tone: d.tone, rules: d.rules, ...(d.setting && { setting: d.setting }), people: [], places: [], items: [], nextId: 1, lastDirectorAt: 0, lastChapterAt: 0 };
  for (const p of d.places) w.places.push({ id: newId(w, 'o'), name: p.name, description: p.description, indoor: p.indoor, ground: p.ground, x: 0, y: 0, w: 5, h: 4, props: p.props, exits: [], facts: p.facts, talk: 0, quietUntil: 0 });
  const at = (n: string) => (w.places.find((p) => p.name === n) ?? w.places[0]!).id;
  for (const p of d.places) for (const e of p.exits) if (w.places.some((x) => x.name === e)) connect(w, at(p.name), at(e));
  layout(w.places, d.places.map((p) => p.size));
  const { start, family: f } = texts(d.language), by = (n: string) => w.people.find((p) => p.name === n);
  d.people.forEach((p, i) => addPerson(w, { name: p.name, age: p.age, ...(p.gender && { gender: p.gender }), ...(p.sterile !== undefined && { sterile: p.sterile }), role: p.role, character: p.character, goal: p.goal, secret: p.secret, ...(p.limits && { limits: p.limits }), voice: p.voice, placeId: at(p.place), nextAt: 1 + (i % 5), ...(infant(p) ? { doing: f.baby.doing, mood: f.baby.mood } : start) }));
  for (const p of d.people) if (p.parents?.length) setParents(w, by(p.name)!, p.parents.map((n) => by(n)!.id));
  for (const p of d.people) if (p.partner) { const a = by(p.name)!, b = by(p.partner.name)!, { as } = p.partner; if (!a.partner) { join(w, a, b, as); for (const [x, y] of [[a, b], [b, a]] as const) x.relations[y.id] = { value: as === 'couple' ? 55 : 60, note: f.note[as] }; } }
  for (const p of d.people) if (p.pregnant) expecting(w, by(p.name)!, p.pregnant);
  for (const a of w.people) for (const b of w.people) if (['sibling', 'grandparent', 'grandchild'].includes(kin(w, a, b) ?? '')) a.relations[b.id] ??= { value: 40, note: '' };
  for (const i of d.items) w.items.push({ id: newId(w, 'i'), name: i.name, kind: i.kind, qty: i.qty, placeId: at(i.place), ownerId: null, hiddenBy: i.hidden ? 'world' : null });
  for (const p of d.places) if (p.lock) {
    const o = w.places.find((x) => x.name === p.name)!, { key } = p.lock, holder = key?.person && w.people.find((x) => x.name === key.person); o.locked = true;
    if (key) putKey(w, o, holder ? { person: holder.id } : { place: at(key.place ?? ''), hidden: key.hidden });
  }
  for (const r of d.relations) { const a = w.people.find((p) => p.name === r.from), b = w.people.find((p) => p.name === r.to); if (a && b && a !== b) a.relations[b.id] = { value: r.value, note: r.note }; }
  return w;
}
