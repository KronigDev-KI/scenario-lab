/** What the model is asked about families: a yes or no, a name, who a child becomes, and what happens while much time passes at once. */
import { others } from './actions.ts';
import type { Gender } from './cast.ts';
import { ways } from './doors.ts';
import { type Answer, familyOf, infant, join, kin, mayConceive, mayLove, parentsOf, part, partnerOf, type Question, spareName, thinking } from './family.ts';
import { texts } from './i18n/index.ts';
import { ask, speech, text } from './llm.ts';
import { bodyText, feeling, int, kinText, list, obj, situation, system, when, withKids, within } from './mind.ts';
import { barred, childlike, grown, unfit } from './minors.ts';
import { type Bond, clamp, dayOf, living, type Person, person, place, relate, remember, type World, type WorldEvent } from './world.ts';

/** The other one decides, with everything they know and feel, in a question of their own. Nobody else answers for them. */
export async function answer(w: World, q: Question, signal?: AbortSignal): Promise<Answer> {
  const t = texts(w.language), a = person(w, q.by)!, b = person(w, q.to)!, here = others(w, b), fertile = q.kind === 'intimate' && mayConceive(w, a, b), close = familyOf(w, b), fit = (s?: string) => (s && barred(w, b, s, close) ? '' : s);
  const known = situation(w, b).slice(0, -1);
  const r = await ask<Omit<Answer, 'yes'> & { yes: 'yes' | 'no' }>({
    system: system(w), user: [...known, t.family.decide({
      question: t.family.asksYou[q.kind](a.name), who: `${a.name}, ${a.age}, ${a.role}`, feeling: feeling(w, b, a), note: b.relations[a.id]?.note ?? '', bond: [a, b].every((p) => partnerOf(w, p)) ? kinText(w, b, a) : '',
      here: here.map((o) => `${o.name} (${o.sleeping ? t.doing.sleeping : o.doing})`).join('; '), body: bodyText(w, b), limits: b.limits || t.limits, mood: b.mood, fertile, last: b.plan,
    })],
    schema: obj({ thought: text(300, 10), yes: { enum: ['no', 'yes'] }, words: speech(t.quotes, 300, true), mood: text(40, 3), ...(fertile && { prevent: { type: 'boolean' } }) }), maxTokens: 320, temperature: 0.7, signal, seat: b.id,
  });
  return { ...r, thought: fit(r.thought), words: fit(r.words) };
}

/** The parents choose the name. One that is taken or none at all becomes one from the list. */
export async function christen(w: World, m: Person, gender: Gender, signal?: AbortSignal): Promise<string> {
  const t = texts(w.language), he = partnerOf(w, m) ?? person(w, m.pregnant?.by ?? null), about = (p: Person) => `${p.name}, ${p.age}, ${p.role}. ${p.character}`, taken = w.people.map((p) => p.name);
  const r = await ask<{ name: string }>({ system: t.invent(withKids(w)), user: t.family.nameAsk({ premise: w.premise, mother: about(m), father: he ? about(he) : '', boy: gender === 'man', taken }), schema: obj({ name: text(16, 2) }), maxTokens: 60, temperature: 0.9, signal });
  const name = r.name.trim().split(/[\s,.;]+/)[0] ?? '';
  return /^\p{Lu}\p{L}[\p{L}'-]*$/u.test(name) && !taken.some((n) => n.toLowerCase() === name.toLowerCase()) ? name : spareName(w, gender);
}

/** A child is a year older: who it is follows from who it was, its parents and what it has lived through. */
export async function grow(w: World, p: Person, signal?: AbortSignal): Promise<void> {
  const t = texts(w.language), lived = p.memories.filter((m) => m.weight >= 1.4).sort((a, b) => b.weight - a.weight || b.t - a.t).slice(0, 22).sort((a, b) => a.t - b.t);
  const r = await ask<Pick<Person, 'role' | 'character' | 'voice' | 'goal'> & { limits: string }>({
    system: t.invent(withKids(w)), user: t.family.growAsk({ name: p.name, age: p.age, gender: p.gender ? t.family.sex[p.gender === 'man' ? 0 : 1]! : '', role: p.role, character: p.character, voice: p.voice, goal: p.goal, limits: p.limits || '-', parents: parentsOf(w, p).filter((o) => o.alive).map((o) => `${o.name}, ${o.role}. ${o.character}`), lived: lived.map((m) => m.text) }),
    schema: obj({ role: text(60, 3), character: text(400, 20), voice: text(200, 10), goal: text(260, 10), limits: text(360, 20) }), maxTokens: 600, temperature: 0.6, signal,
  });
  const fit = grown(p) ? (s: string) => s : childlike;
  Object.assign(p, { role: fit(r.role).replace(/\.$/, ''), character: fit(r.character), voice: fit(r.voice), goal: fit(r.goal), limits: fit(r.limits) }); p.shaped = p.age;
}

const BONDS = ['couple', 'engaged', 'married', 'separated'] as const;
/** What of a long time is worth telling, in order and with its day. Small things only fill what births, deaths and bad illnesses leave. */
export function settled(w: World, events: WorldEvent[], most = 40): string[] {
  const told = new Set([...events.filter((e) => e.weight >= 2), ...events.filter((e) => e.weight === 1)].slice(0, most));
  return events.filter((e) => told.has(e)).map((e) => texts(w.language).jump.on(dayOf(w, e.t), e.text));
}
/** What people made of a stretch of time that nobody decided in. What the rules have settled is given, the model only tells how they lived. */
export async function drift(w: World, from: number, events: WorldEvent[], signal?: AbortSignal): Promise<WorldEvent[]> {
  const t = texts(w.language), all = thinking(w), here = new Map(all.map((p) => [p, place(w, p.placeId)!])), span = t.jump.span((w.t - from) / 1440); if (!all.length) return [];
  const pairs = all.flatMap((a, i) => all.slice(i + 1).filter((b) => mayLove(w, a, b) && (partnerOf(w, a) === b || (!partnerOf(w, a) && !partnerOf(w, b) && (a.relations[b.id]?.value ?? 0) >= 15 && (b.relations[a.id]?.value ?? 0) >= 15))).map((b) => ({ a, b, key: `${a.name} | ${b.name}` }))).slice(0, 24);
  const couples = pairs.filter(({ a, b }) => partnerOf(w, a) === b && mayConceive(w, a, b));
  const ties = (p: Person) => all.filter((o) => o !== p && (kin(w, p, o) || Math.abs(p.relations[o.id]?.value ?? 0) >= 15)).slice(0, 8).map((o) => `${o.name}: ${[feeling(w, p, o), kinText(w, p, o)].filter(Boolean).join(', ')}`).join('; ');
  const before = all.flatMap((p) => p.memories.filter((m) => m.t <= from && m.weight >= 2.5).slice(-4).map((m) => ({ t: m.t, text: `${p.name}: ${m.text}` }))).sort((a, b) => a.t - b.t).slice(-24);
  type Told = { memory: string; place: string; plan: string; mood: string };
  const r = await ask<{ story: string; people: Record<string, Told>; relations: { from: string; to: string; change: number; note: string }[]; bonds?: { pair: string; now: (typeof BONDS)[number] }[]; child?: Record<string, 'yes' | 'no' | 'open'> }>({
    system: t.jump.system({ premise: w.premise, tone: w.tone, kids: withKids(w) }),
    user: t.jump.ask({ from: when(w, from), to: when(w, w.t), span, people: living(w).map((p) => (infant(p) ? `${p.name}, ${p.age}, ${p.role}.` : `${p.name}, ${p.age}, ${p.role}. ${p.character} ${p.goal} [${bodyText(w, p)}]${ties(p) ? ` ${ties(p)}` : ''}`)), before: before.map((m) => t.jump.on(dayOf(w, m.t), m.text)), facts: settled(w, events), places: w.places.map((o) => o.name), pairs: pairs.length > 0, wants: couples.length > 0 }),
    schema: obj({
      story: text(900, 40), people: obj(Object.fromEntries(all.map((p) => [p.name, obj({ memory: text(260, 15), place: { enum: [here.get(p)!.name, ...within(w, here.get(p)!, Infinity, p).map((o) => o.name)] }, plan: text(160, 5), mood: text(40, 3) })]))),
      relations: list(obj({ from: { enum: all.map((p) => p.name) }, to: { enum: all.map((p) => p.name) }, change: int(-40, 40), note: text(140, 5) }), all.length > 1 ? Math.min(12, all.length * 2) : 0),
      ...(pairs.length && { bonds: list(obj({ pair: { enum: pairs.map((x) => x.key) }, now: { enum: BONDS } }), Math.min(4, pairs.length)) }), ...(couples.length && { child: obj(Object.fromEntries(couples.map((x) => [x.key, { enum: ['yes', 'no', 'open'] }]))) }),
    }), maxTokens: 700 + 170 * all.length, temperature: 0.65, signal,
  });
  const out: WorldEvent[] = [], fine = (s: string, p: Person) => (grown(p) ? s : childlike(s)), fits = !unfit(w, r.story, living(w));
  out.push({ t: w.t, kind: 'world', placeId: null, actorId: null, targetId: null, text: fits ? r.story : t.jump.passes(span), weight: 2 });
  for (const p of all) {
    const x = r.people[p.name]; if (!x) continue;
    const to = w.places.find((o) => o.name === x.place); if (to) p.placeId = to.id;
    remember(p, w.t, t.jump.lived(span, fine(x.memory, p)), 3.5); p.plan = fine(x.plan, p); p.mood = fine(x.mood, p); p.reflectedAt = w.t;
  }
  for (const x of r.relations) { const a = all.find((p) => p.name === x.from), b = all.find((p) => p.name === x.to); if (a && b && a !== b && x.change) { const e = relate(w, a, b, x.change, grown(a) && grown(b) ? x.note : childlike(x.note)); if (e) out.push(e); } }
  for (const x of r.bonds ?? []) {
    const pair = pairs.find((y) => y.key === x.pair); if (!pair) continue;
    const { a, b } = pair, mates = partnerOf(w, a) === b, was: Bond | undefined = mates ? a.partner!.as : undefined, f = t.family, say = (s: string, weight: number) => out.push({ t: w.t, kind: 'action', placeId: a.placeId, actorId: a.id, targetId: b.id, text: s, weight });
    if (x.now === 'separated') { if (!mates) continue; say((was === 'married' ? f.divorces : f.parts)(a.name, b.name), 3); part(a, b); for (const [p, o] of [[a, b], [b, a]] as const) { remember(p, w.t, (was === 'married' ? f.youDivorce : f.youPart)(o.name), 5); relate(w, p, o, -25, ''); } continue; }
    if (x.now === was || was === 'married' || (!mates && (partnerOf(w, a) || partnerOf(w, b))) || !mayLove(w, a, b)) continue;
    join(w, a, b, x.now); const [told, you] = x.now === 'married' ? [f.wed, f.youWed] : x.now === 'engaged' ? [f.engaged, f.youEngaged] : [f.couple, f.youCouple];
    say(told(a.name, b.name), x.now === 'married' ? 3 : 2); for (const [p, o] of [[a, b], [b, a]] as const) { remember(p, w.t, you(o.name), 5); relate(w, p, o, 15, f.note[x.now]); }
  }
  for (const { a, b, key } of couples) { const wish = r.child?.[key]; if (wish && partnerOf(w, a) === b) for (const p of [a, b]) { if (wish === 'open') delete p.partner!.child; else p.partner!.child = wish === 'yes'; } }
  // The small ones are where somebody looks after them.
  for (const c of living(w)) if (infant(c)) { const o = parentsOf(w, c).find((p) => p.alive) ?? all.find((p) => c.raisedBy?.includes(p.id)) ?? all.find(grown); if (o) c.placeId = o.placeId; }
  return out;
}
