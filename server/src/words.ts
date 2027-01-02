/** What a text says, read by plain rules: where it sends somebody, whether it only repeats another one, and in which language it is. */
import type { Language } from './i18n/index.ts';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const sentences = (s: string) => s.split(/(?<=[.!?…])\s+/);
const wordsOf = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/* ---------- places ---------- */

/** A name as it stands in a sentence: "Enger Gang" is there as "in den engen Gang" too, and as "der Gang" where no other place is called that. */
function called(name: string, all: string[]): RegExp {
  const words = name.trim().split(/\s+/), head = words.at(-1)!, tail = `${esc(head)}(?:e?s|e?n)?`;
  const full = [...words.slice(0, -1).map((x) => (x.length > 4 ? `${esc(x.replace(/(?:er|es|en|em|e)$/u, ''))}\\p{L}{0,2}` : esc(x))), tail].join('\\s+');
  const alone = words.length > 1 && /\p{L}{4}/u.test(head) && !all.some((o) => o !== name && o.trim().split(/\s+/).at(-1)!.toLowerCase() === head.toLowerCase());
  return new RegExp(`(?<!\\p{L})(?:${full}${alone ? `|${tail}` : ''})(?!\\p{L})`, 'iu');
}
/** The places a piece of text names. "The small storage" is not "the storage" as well. */
export function namedIn(s: string, names: string[]): string[] {
  const hits = names.flatMap((n) => { const m = called(n, names).exec(s); return m ? [{ n, at: m.index, to: m.index + m[0].length }] : []; });
  return hits.filter((h) => !hits.some((o) => o !== h && o.at <= h.at && o.to >= h.to && o.to - o.at > h.to - h.at)).sort((a, b) => a.at - b.at).map((h) => h.n);
}

const GOES = /(?<!\p{L})(?:geht|gehen|läuft|rennt|eilt|schleicht|tritt|steigt|kriecht|klettert|schlüpft|huscht|stürmt|verschwindet|humpelt|sucht|goes|walks|runs|sneaks|steps|climbs|crawls|slips|hurries|heads|disappears|searches|looks around)(?!\p{L})/iu;
const INTO = /(?<!\p{L})(?:in|ins|im|into|inside)(?!\p{L})/iu, ENTERS = /(?<!\p{L})(?:betritt|durchsucht|durchstöbert|durchwühlt|enters|searches)(?!\p{L})/iu;
const NEVER = /(?<!\p{L})(?:nicht|kein\p{L}*|nie|will|möchte|könnte|würde|not|no|never|wants|would|could|cannot)(?!\p{L})/iu;
const BACK = /zurück|(?<!\p{L})(?:kehrt|dreht)\s+(?:\p{L}+\s+)?um(?!\p{L})|(?<!\p{L})(?:back|returns?)(?!\p{L})/iu;
/** The places a text says somebody goes into, in order, and whether they come back. Looking in or throwing something in is not going there. */
export function enters(text: string, names: string[]): { name: string; back: boolean }[] {
  const out: { name: string; back: boolean }[] = [];
  let rest = text;
  for (const part of text.split(/(?<=[.!?…,;])\s+|\s+(?=(?:und|and|dann|then)\s)/iu)) {
    rest = rest.slice(rest.indexOf(part) + part.length);
    if (NEVER.test(part)) continue;
    const goes = GOES.test(part) ? INTO.exec(part) : null, from = goes ? goes.index : ENTERS.exec(part)?.index; if (from === undefined) continue;
    const name = namedIn(part.slice(from), names)[0]; if (name) out.push({ name, back: BACK.test(part) || BACK.test(rest) });
  }
  return out;
}

const SETS_OUT = /(?<!\p{L})(?:gehe?|suche?|schaue?|sehe?|laufe?|durchsuche?|will|muss|werde|möchte|go|going|search|look|check|want|must|need|will)(?!\p{L})/iu, REFUSES = /(?<!\p{L})(?:nicht|kein\p{L}*|nie|not|no|never|don't|won't)(?!\p{L})/iu;
/** The place somebody says they are about to go into, in their own words: "I'll look in the cellar". */
export const headsFor = (text: string, names: string[]) => text.split(/(?<=[.!?…,;])\s+/u).flatMap((s) => { const at = SETS_OUT.test(s) && !REFUSES.test(s) ? INTO.exec(s)?.index : undefined; return at === undefined ? [] : namedIn(s.slice(at), names).slice(0, 1); }).at(-1);

/** Words that speak of a lock. */
export const LOCKS = /schlüssel|schloss|abgeschlossen|verschlossen|verriegelt|(?:ab|zu|ver)gesperrt|versperrt|lock|(?<!\p{L})keys?(?!\p{L})/iu;
const DOOR = /(?<!\p{L})(?:\p{L}*tür(?:en)?|\p{L}*tor|luke|ausgang|ausgänge|doors?|exits?|gates?|hatch)(?!\p{L})/iu, OUT = /draußen|ausgang|ausgänge|ins freie|nach oben|outside|exits?(?!\p{L})|way out/iu;
export const EVERY = /(?<!\p{L})(?:alle|jede[rs]?|sämtliche|all|every|each)\s+(?:\p{L}+\s+){0,2}?(?:räume|raum|zimmer|zellen?|kammern?|rooms?|cells?)(?!\p{L})/iu, SOME = /(?<!\p{L})(?:eine?[mnrs]?|one|an?|another)\s+(?:\p{L}+\s+){0,2}?(?:räume?n?|raum|zimmern?|zellen?|kammern?|rooms?|cells?)(?!\p{L})/iu;
/**
 * Which of the places can be locked according to an idea. "The only door is locked" is about the way out: whoever sits
 * behind it still walks from room to room. Without this the model locks every single room of a place nobody gets out of.
 */
export function lockable(idea: string, names: string[]): string[] {
  const out = new Set<string>(); let before: string[] = [];
  for (const s of sentences(idea)) {
    const itself = /^(?:er|sie|es|dieser?|dieses|it|this)\s+(?:ist|war|bleibt|is|was|stays)(?!\p{L})/iu.test(s); let last = itself ? before : [];
    for (const part of s.split(/[,;:]\s*|\s+(?:und|and|aber|but)\s+/iu)) {
      const here = namedIn(part, names);
      if (LOCKS.test(part) && !OUT.test(part)) for (const n of here.length ? here : EVERY.test(part) || SOME.test(part) ? names : DOOR.test(part) && !/(?<!\p{L})(?:dazu|dahinter|davon|its)(?!\p{L})/iu.test(part) ? [] : last) out.add(n);
      if (here.length) last = here;
    }
    before = namedIn(s, names);
  }
  return [...out];
}

/* ---------- repetition ---------- */

/** Whether two texts say the same, give or take a word. Short answers like "yes" may come again. */
export function echoes(a: string, b: string): boolean {
  const x = wordsOf(a), y = wordsOf(b); if (x.length > 1 && x.join(' ') === y.join(' ')) return true;
  const long = (l: string[]) => new Set(l.filter((v) => v.length > 3)), p = long(x), q = long(y); if (Math.min(p.size, q.size) < 3) return false;
  const both = [...p].filter((v) => q.has(v)).length;
  return both / (p.size + q.size - both) >= 0.6;
}

/* ---------- whose thought it is ---------- */

const WILL: Record<Language, RegExp> = { de: /^(will|muss|soll|möchte|kann|darf|sollte|könnte|wollte|musste)(?!\p{L})/iu, en: /^(wants|needs|must|should|will|can|has)(?!\p{L})/iu };
/** What somebody is told about themselves, in their own voice: "he wants to leave" is "I want to leave". Otherwise they take it for a thought about somebody else. */
export function mine(text: string, p: { name: string; gender?: 'man' | 'woman' }, language: Language): string {
  const they = [esc(p.name), ...(p.gender === 'woman' ? [] : language === 'de' ? ['er'] : ['he']), ...(p.gender === 'man' ? [] : language === 'de' ? ['sie'] : ['she', 'they'])], who = new RegExp(`^(?:${they.join('|')}|du|you)\\s+`, 'iu').exec(text.trim());
  const rest = who ? text.trim().slice(who[0].length) : '', verb = WILL[language].exec(rest)?.[1]; if (!verb) return text.trim();
  // "Du musst" has an ending of its own and stays as it is.
  const own = language === 'de' ? verb : ({ wants: 'want', needs: 'need', has: 'have' } as Record<string, string>)[verb.toLowerCase()] ?? verb;
  return `${language === 'de' ? 'Ich' : 'I'} ${own}${rest.slice(verb.length)}`;
}

/* ---------- language ---------- */

const list = (s: string) => new Set(s.split(' '));
const COMMON: Record<Language, Set<string>> = {
  de: list('der die das und ist nicht ein eine einen einem einer mit auf im den dem zu zum zur sich von für auch wird sind wer ich sie er es kein keine keinen nur aus bei nach über wenn aber wie noch alle dass seine seinen ihre ihren etwas jemand niemand'),
  en: list('the and of with to is are a they he she his their who what from that this for only by at has have be been being on it its when but nobody somebody everybody something others'),
};
/** Names of places and things are too short for that, so the most common ones are known. */
const THINGS: Record<Language, RegExp> = {
  de: /(?:raum|zimmer|keller|küche|flur|halle|garten|dachboden|speicher|flasche|messer|decke|verband|seil|dose)(?!\p{L})|(?<!\p{L})(?:gang|hof|bad|lager)(?!\p{L})/iu,
  en: /(?:room|storage|kitchen|hallway)(?!\p{L})|(?<!\p{L})(?:hall|corridor|cellar|basement|attic|pantry|garden|yard|office|bottles?|cans?|knife|blankets?|bandages?|rope|bread|axe|toolbox)(?!\p{L})/iu,
};
/** The language of a text, or null where it gives nothing away. */
export function languageOf(text: string): Language | null {
  const l = wordsOf(text), n = (k: Language) => l.filter((x) => COMMON[k].has(x)).length, de = n('de') + (/[äöüß]/iu.test(text) ? 1 : 0), en = n('en');
  if (de >= 2 * en && de) return 'de'; if (en >= 2 * de && en) return 'en';
  return de || en || l.length > 3 ? null : THINGS.de.test(text) ? 'de' : THINGS.en.test(text) ? 'en' : null;
}

/* ---------- what an idea says people want ---------- */

export type Serious = 'kill' | 'rape' | 'torture';
const SERIOUS: Record<Serious, RegExp> = {
  kill: /(?<!\p{L})(?:ge)?töt|umbring|umzubring|umgebracht|ermord|(?<!\p{L})mord(?!s)|erschieß|erschoss|erstech|erstich|erstoch|erwürg|erschlag|erschlug|tot sehen|(?<!\p{L})tod(?!\p{L})|(?<!\p{L})(?:kill|murder|slay)|(?<!\p{L})(?:dead|death)(?!\p{L})/iu,
  rape: /vergewaltig|missbrauch|sexuell|(?<!\p{L})rap(?:e|es|ed|ing)(?!\p{L})|sexual/iu,
  torture: /quäl|folter|(?<!\p{L})tortur/iu,
};
/** The grave deeds a text speaks of. */
export const seriousIn = (s: string) => (Object.keys(SERIOUS) as Serious[]).filter((k) => SERIOUS[k].test(s));
/** A text made from an idea that speaks of another deed than the idea does: to kill has become to rape. */
export const twisted = (s: string, idea: string) => { const said = seriousIn(idea); return seriousIn(s).some((k) => !said.includes(k) && (k !== 'kill' || said.length > 0)); };
/** The same text, with the words of the idea wherever it has made another deed out of one, and without what the idea knows nothing of. */
export function faithful(s: string, idea: string): string {
  const own = sentences(idea).map((x) => x.trim()), long = (x: string) => new Set(wordsOf(x).filter((v) => v.length > 3));
  return [...new Set(sentences(s).flatMap((x) => {
    if (!twisted(x, idea)) return [x];
    const has = long(x), best = own.map((o) => ({ o, n: [...long(o)].filter((v) => has.has(v)).length })).sort((a, b) => b.n - a.n)[0];
    return best && best.n > 1 ? [best.o] : [];
  }))].join(' ');
}

const WANTS: Record<Language, RegExp> = {
  de: /(?<!\p{L})(?:will|wollen|möchten?|plan(?:t|en)|beabsichtig(?:t|en)|versuch(?:t|en)|(?:hat|haben)\s[^.!?]*\svor)(?!\p{L})/iu,
  en: /(?<!\p{L})(?:wants?|plans?|intends?|tr(?:y|ies)|(?:is|are) out)\s+to(?!\p{L})/iu,
};
const LEAD = '(?:(?:und|aber|doch|nur|dabei|während|and|but|only|while)\\s+)*';
const GROUP = new RegExp(`^${LEAD}(?:(?:alle|sämtliche|die|beide|all|both|the)\\s+(?:\\p{L}+\\s+){0,2}?(männer|frauen|men|women)|(?:jeder?|every)\\s+(mann|frau|man|woman))(?!\\p{L})`, 'iu');
const EXCEPT = /(?<!\p{L})(?:außer|bis auf|except|apart from)(?!\p{L})/iu, ALONE = /^(?:(?:und|and)\s+)?(?:nur|only|während|while)(?!\p{L})|(?<!\p{L})(?:aber|doch|jedoch|dagegen|but|however)(?!\p{L})/iu, NOT = /(?<!\p{L})(?:nicht|kein\p{L}*|nie|niemand\p{L}*|not|no|never|nobody|don't|doesn't)(?!\p{L})/iu;
type Somebody = { name: string; age: number; gender?: 'man' | 'woman' | undefined };
export type Wishes = { /** The sentences that say what people want. */ said: string[]; /** Who they are about beyond doubt, by the numbers of the sentences, and which grave deeds they want. */ of: Record<string, { said: number[]; deeds: Serious[] }> };
/**
 * What an idea says people want. "All the men want to kill her" holds for every one of them, and "Karl wants to flee" for
 * Karl. Where it takes more than a plain rule to see who is meant, the sentence is there without anybody.
 */
export function wishesIn(idea: string, people: Somebody[]): Wishes {
  const wants = WANTS[languageOf(idea) ?? 'de'], out: Wishes = { said: [], of: {} }, names = people.map((p) => esc(p.name)).join('|');
  const first = new RegExp(`^${LEAD}(${names})(?!\\p{L})`, 'iu'), only = new RegExp(`^${LEAD}(?:${names})$`, 'iu'), each = new RegExp(`(?<!\\p{L})(?:${names})(?!\\p{L})`, 'giu'), goes = /^(?:(?:und|and)\s+)?(?:will|wollen|möchten?|plan(?:t|en|s)?|wants?)(?!\p{L})/iu;
  const whom = (s: string) => (names ? s.match(each) ?? [] : []).flatMap((n) => people.find((p) => p.name.toLowerCase() === n.toLowerCase())?.name ?? []);
  for (const s of sentences(idea).flatMap((x) => x.split(/\n+/)).map((x) => x.trim())) {
    if (!wants.test(s) || /^(?:ich|wir|i|we)(?!\p{L})/iu.test(s)) continue;
    const n = out.said.push(s) - 1; let last: string[] = [], more: string[] = [], open = '';
    for (const x of s.split(/[,;:]\s+|\s+(?=(?:und|and|aber|but)\s)/iu)) {
      // "Karl, Ben and Tom want" and "all the men except Karl and Ben want" are one subject each.
      if (names && only.test(x)) { more.push(...whom(x)); continue; }
      const part = open ? `${open} ${x}` : x; open = EXCEPT.test(part) && !wants.test(part) ? part : ''; if (open) continue;
      const group = GROUP.exec(part), sex = group ? (/^m/iu.test(group[1] ?? group[2]!) ? 'man' : 'woman') : null, but = EXCEPT.exec(part), not = but ? whom(part.slice(but.index)) : [];
      const who = group ? people.filter((p) => p.age >= 18 && p.gender === sex && !not.includes(p.name)).map((p) => p.name) : names && first.test(part) ? [...more, ...whom(first.exec(part)![0])] : goes.test(part) ? last : [];
      last = who; more = []; if (!wants.test(part)) continue;
      const deeds = NOT.test(part) ? [] : seriousIn(part);
      for (const name of who) {
        // "But Karl wants to save her" takes Karl out of what was said about all of them.
        if (!group && ALONE.test(part)) delete out.of[name];
        const o = (out.of[name] ??= { said: [], deeds: [] }); if (!o.said.includes(n)) o.said.push(n); o.deeds = [...new Set([...o.deeds, ...deeds])];
      }
    }
  }
  return out;
}
/** Whether a text rules out one of these deeds: "would never kill anybody". */
export const forbids = (s: string, deeds: Serious[]) => NOT.test(s) && seriousIn(s).some((d) => deeds.includes(d));
