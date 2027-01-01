/** A whole world as one JSON file, to analyse it or to retell it. The format is described in docs/export.md. */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ailsOf } from './ails.ts';
import { bodyLook } from './body.ts';
import { root } from './config.ts';
import type { Store } from './db.ts';
import { shutIn } from './doors.ts';
import { apply } from './delta.ts';
import { UserError } from './errors.ts';
import { clockOf, dayOf, type World } from './world.ts';

const VERSION = 1, BATCH = 50;
const lab = (JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: string }).version;

/** Without what a file system does not take. */
export const exportName = (title: string) => `${title.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').trim().replace(/\.+$/, '') || 'world'}.json`;

/** What holds somebody back, or what has become of their body. Only there when there is something to say. */
function states(w: World, p: World['people'][number]) {
  if (!p.alive) return { body: bodyLook(w, p) };
  const list = [...(p.bound ? ['bound'] : []), ...(shutIn(w, p) ? ['locked_in'] : []), ...((p.out ?? 0) > w.t ? ['unconscious'] : []), ...(p.ill?.some((i) => i.from <= w.t && i.until > w.t) || p.ails ? ['ill'] : [])];
  return { ...(list.length && { state: list }), ...(p.ails && { ails: ailsOf(p) }), ...(p.pregnant && { pregnant: true }) };
}

/** Read in small parts, so that a long world does not fill the memory and a running one can go on meanwhile. */
export async function* exportWorld(store: Store, id: number): AsyncGenerator<string> {
  const run = await store.run(id), start = run && await store.stateAt(id, 0), end = run && await store.stateAt(id, run.step);
  if (!run || !start || !end) throw new UserError('no_run');
  const at = (t: number) => ({ t, day: dayOf(start, t), clock: clockOf(start, t) });
  const parent = run.parentId === null ? null : await store.run(run.parentId);
  const chapters = (await store.chapters(id)).filter((c) => c.step <= run.step);
  const head = {
    format: 'scenario-lab-world', version: VERSION, lab, exportedAt: new Date().toISOString(),
    world: { title: run.title, language: start.language, premise: start.premise, tone: start.tone, createdAt: run.createdAt, steps: run.step, from: at(0), to: at(run.t), branchOf: run.parentStep === null ? null : { title: parent?.title ?? null, step: run.parentStep } },
    chapters: chapters.map(({ title, text, turning, tension, t0, t1 }) => ({ title, text, turning, tension, from: at(t0), to: at(t1) })),
    start, end,
  };
  yield `${JSON.stringify(head).slice(0, -1)},\n"steps":[`;

  let state = start;
  /** Everything anybody ever remembered. People forget, the file does not. */
  const memories = new Map<string, { t: number; text: string; weight: number }[]>(), seen = new Set<string>();
  const collect = (w: World, before?: World) => {
    for (const p of w.people) {
      if (p.memories === before?.people.find((x) => x.id === p.id)?.memories) continue;
      const list = memories.get(p.id) ?? []; memories.set(p.id, list);
      for (const { t, text, weight } of p.memories) { const key = `${p.id} ${t} ${text}`; if (!seen.has(key)) { seen.add(key); list.push({ t, text, weight }); } }
    }
  };
  collect(start);
  for (let from = 1; from <= run.step; from += BATCH) {
    const to = Math.min(run.step, from + BATCH - 1), steps = await store.steps(id, from, to), events = Map.groupBy(await store.stepEvents(id, from, to), (e) => e.step);
    if (steps.length !== to - from + 1) throw new UserError('no_run');
    let out = '';
    for (const { n, t, patch } of steps) {
      const before = state; state = apply(state, patch) as World;
      collect(state, before);
      const place = new Map(state.places.map((p) => [p.id, p.name])), person = new Map(state.people.map((p) => [p.id, p.name])), name = (m: Map<string, string>, key: string | null) => (key && m.get(key)) || null;
      out += `${n > 1 ? ',' : ''}\n${JSON.stringify({
        n, ...at(t),
        events: (events.get(n) ?? []).map(({ id: _, step: __, t: when, ...e }) => ({ ...at(when), ...e, place: name(place, e.placeId), actor: name(person, e.actorId), target: name(person, e.targetId) })),
        people: state.people.map((p) => ({ name: p.name, place: name(place, p.placeId), doing: p.doing, mood: p.mood, alive: p.alive, sleeping: p.sleeping, health: Math.round(p.health), hunger: Math.round(p.needs.hunger), thirst: Math.round(p.needs.thirst), fatigue: Math.round(p.needs.fatigue), stress: Math.round(p.needs.stress), ...states(state, p) })),
        change: patch,
      })}`;
    }
    yield out;
  }
  yield `\n],\n"memories":${JSON.stringify(state.people.map((p) => ({ id: p.id, name: p.name, all: (memories.get(p.id) ?? []).sort((a, b) => a.t - b.t).map((m) => ({ ...at(m.t), text: m.text, weight: m.weight })) })))}}\n`;
}
