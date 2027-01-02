/** What an idea says people want becomes what they want. Left to themselves, the men of "all the men want to kill her" think up goals of their own, and some of them protect her. */
import { type Language, texts } from './i18n/index.ts';
import { ask, text } from './llm.ts';
import { type Draft, int, list, obj } from './mind.ts';
import { childlike, grown, sheltered } from './minors.ts';
import { forbids, type Serious, seriousIn, twisted, wishesIn } from './words.ts';

const SUFFERS = /(?<!\p{L})(?:wird|werden|wurde|worden)(?!\p{L})|(?<!\p{L})(?:is|gets?|being|be|been)(?!\p{L})/iu, OWN = /(?<!\p{L})(?:will|möchte|hofft|versucht|nicht|nie|ohne|bevor|wants?|hopes?|tries|not|never|without|before)(?!\p{L})/iu;
/** A goal that only says what others do to somebody is their fate: "is killed by the five men". */
export const fated = (goal: string, deeds: Serious[]) => { const first = goal.split(/[,;.]/)[0]!; return SUFFERS.test(first) && !OWN.test(first) && seriousIn(first).some((d) => deeds.includes(d)); };
const parted = (s: string) => s.trim().split(/(?<=[.!?…])\s+/);

/** Sets the goal, and for grave deeds the limits too, of everybody the idea says it of. Whoever it says nothing about keeps what they have. */
export async function heed(idea: string, people: Draft['people'], language: Language, signal?: AbortSignal): Promise<void> {
  const { said, of } = wishesIn(idea, people); if (!said.length) return;
  const t = texts(language), grave = seriousIn(said.join(' ')).length > 0, by = said.map((_, i) => people.filter((p) => of[p.name]?.said.includes(i)).map((p) => p.name));
  const one = obj({ says: list(int(1, said.length), said.length), wants: text(200, 1), ...(grave && { limits: text(360, 1) }) });
  const { people: r } = await ask<{ people: Record<string, { says: number[]; wants: string; limits?: string }> }>({
    system: t.inventReader, user: t.inventWants(idea, said, people, by.flatMap((who, i) => (who.length ? [t.inventHolds(i + 1, who)] : [])), grave),
    schema: obj({ people: obj(Object.fromEntries(people.map((p) => [p.name, one]))) }), maxTokens: (grave ? 190 : 100) * people.length + 100, temperature: 0.2, signal,
  });
  const kids = people.filter((p) => !grown(p)).map((p) => p.name);
  for (const p of people) {
    const sure = of[p.name], x = r[p.name];
    // Where a plain rule has settled who a sentence is about, the model adds nobody to it.
    const own = sure ? sure.said : [...new Set(x?.says ?? [])].map((n) => n - 1).filter((i) => said[i] && !by[i]!.length);
    if (!own.length) { if (fated(p.goal, seriousIn(said.join(' ')))) p.goal = t.inventLives; continue; }
    const fit = (s: string) => (grown(p) ? sheltered(s, kids) : childlike(s)), line = own.map((i) => said[i]!).join(' '), wants = x?.wants.trim() ?? '', deeds = sure?.deeds ?? [], has = seriousIn(wants);
    // Its sentence only counts if it speaks of the same deed. Otherwise the words of the idea stand there themselves.
    const same = wants.length > 7 && !twisted(wants, line) && deeds.every((d) => has.includes(d)) && !forbids(wants, deeds) && (!sure || has.every((d) => deeds.includes(d)));
    p.goal = fit(same ? wants : t.inventWish(p.name, line.slice(0, 250)));
    if (!deeds.length) continue;
    const keep = parted(x?.limits ?? '').filter((s) => s.length > 7 && !forbids(s, deeds) && !twisted(s, line)), old = parted(p.limits ?? '').filter((s) => s && !forbids(s, deeds));
    p.limits = fit([t.inventFree(p.name), ...(keep.length ? keep : old)].join(' ').slice(0, 400));
  }
}
