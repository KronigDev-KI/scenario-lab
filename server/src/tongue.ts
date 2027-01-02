/** Brings every text of a draft into one language. The model now and then writes in another one, and the user may choose another one later. */
import { type Language, texts } from './i18n/index.ts';
import { ask, text } from './llm.ts';
import { type Draft, obj } from './mind.ts';
import { childlike, grown, sheltered } from './minors.ts';
import { languageOf } from './words.ts';

type Texts = Pick<Draft, 'language' | 'title' | 'premise' | 'tone' | 'relations'> & { places: Omit<Draft['places'][number], 'props'>[]; people: Draft['people']; items: Draft['items'] };
type Line = { at: string; max: number; set: (s: string) => void };
const SOME = 10;

/** Names and other short texts, the same word only once, and the long ones. Setting a line writes it into the draft. */
function linesOf(d: Texts): { short: Line[]; long: Line[] } {
  const line = <O, K extends keyof O>(o: O, k: K, max: number): Line[] => (typeof o[k] === 'string' && o[k] ? [{ at: o[k], max, set: (s) => { o[k] = s as O[K]; } }] : []);
  return {
    short: [...line(d, 'title', 80), ...line(d, 'tone', 200), ...d.places.flatMap((o) => line(o, 'name', 40)), ...d.people.flatMap((p) => line(p, 'role', 80)), ...d.items.flatMap((i) => line(i, 'name', 40))],
    long: [...line(d, 'premise', 2000), ...d.places.flatMap((o) => [...line(o, 'description', 400), ...o.facts.map((at, i): Line => ({ at, max: 200, set: (s) => { o.facts[i] = s; } }))]), ...d.people.flatMap((p) => [...line(p, 'character', 400), ...line(p, 'voice', 200), ...line(p, 'goal', 300), ...line(p, 'limits', 400), ...line(p, 'secret', 300)]), ...d.relations.flatMap((r) => line(r, 'note', 200))],
  };
}
/** Whether any text of a draft is clearly in another language than its own. */
export const astray = (d: Texts, language = d.language) => { const { short, long } = linesOf(d); return [...short, ...long].some((l) => { const is = languageOf(l.at); return is !== null && is !== language; }); };

/** The same draft in another language. Whoever a text speaks of keeps their name, and everything that names a place follows when it is called something else. Nothing is asked where all of it is in that language already. */
export async function translate<D extends Texts>(from: D, language: Language, idea = '', signal?: AbortSignal): Promise<D> {
  const d = { ...structuredClone(from), language }; if (!astray(d)) return d;
  const t = texts(language).tongue, people = d.people.map((p) => p.name), { short, long } = linesOf(d), places = d.places.map((o) => o.name);
  const turn = async (lines: Line[], words: string[] = []) => {
    const all = Map.groupBy(lines.filter((l) => languageOf(l.at) !== language), (l) => l.at), keys = [...all.keys()], parts = Array.from({ length: Math.ceil(keys.length / SOME) }, (_, i) => keys.slice(i * SOME, (i + 1) * SOME));
    await Promise.all(parts.map(async (part) => {
      const limit = (at: string) => Math.min(...all.get(at)!.map((l) => l.max));
      const r = await ask<Record<string, string>>({ system: t.system, user: t.ask({ idea, people, words, texts: part }), schema: obj(Object.fromEntries(part.map((at, i) => [`t${i + 1}`, text(Math.min(limit(at), Math.max(40, at.length * 2)))]))), maxTokens: 200 + Math.ceil(part.join('').length), temperature: 0.2, signal });
      part.forEach((at, i) => { const s = r[`t${i + 1}`]?.trim(); if (s) for (const l of all.get(at)!) l.set(s.slice(0, l.max)); });
    }));
  };
  // First what things are called, then the texts that speak of them.
  const things = d.items.map((i) => i.name); await turn(short);
  // Two places never share a name.
  d.places.forEach((o, i) => { const name = o.name.replace(/\.$/, '').slice(0, 40), taken = [...d.places.slice(0, i).map((x) => x.name), ...places.slice(i + 1)]; o.name = name !== places[i] && taken.includes(name) ? places[i]! : name; });
  const now = (n: string) => { const i = places.indexOf(n); return i < 0 ? n : d.places[i]!.name; };
  for (const o of d.places) { o.exits = o.exits.map(now); if (o.lock?.key?.place !== undefined) o.lock.key.place = now(o.lock.key.place); }
  for (const x of [...d.people, ...d.items]) x.place = now(x.place);
  for (const x of d.items) x.name = x.name.replace(/\.$/, '');
  await turn(long, [...new Set([...places.map((n, i) => [n, d.places[i]!.name]), ...things.map((n, i) => [n, d.items[i]!.name])].filter(([a, b]) => a !== b).map(([a, b]) => `${a} = ${b}`))]);
  // The limit for children holds in every language.
  const kids = d.people.filter((p) => !grown(p)).map((p) => p.name);
  for (const p of d.people) for (const k of ['role', 'character', 'voice', 'goal', 'limits', 'secret'] as const) if (p[k]) p[k] = grown(p) ? sheltered(p[k], kids) : childlike(p[k]);
  return d;
}
