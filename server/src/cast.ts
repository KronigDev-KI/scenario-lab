/** Who an idea says is there. Read by plain rules, because the model tends to lose count and mixes what was fixed. */
export type Gender = 'man' | 'woman';
export type Cast = { /** How many people in all, null if the idea leaves it open. */ total: number | null; men: number; women: number };

const NUMBERS: Record<string, number> = Object.fromEntries([
  ['ein', 'eine', 'einen', 'einem', 'einer', 'a', 'an', 'one'], ['zwei', 'two'], ['drei', 'three'], ['vier', 'four'], ['fünf', 'five'], ['sechs', 'six'], ['sieben', 'seven'], ['acht', 'eight'], ['neun', 'nine'], ['zehn', 'ten'],
  ['elf', 'eleven'], ['zwölf', 'twelve'], ['dreizehn', 'thirteen'], ['vierzehn', 'fourteen'], ['fünfzehn', 'fifteen'], ['sechzehn', 'sixteen'], ['siebzehn', 'seventeen'], ['achtzehn', 'eighteen'], ['neunzehn', 'nineteen'], ['zwanzig', 'twenty'],
].flatMap((words, i) => words.map((w) => [w, i + 1])));
const MAN = /^(?:mann|man)$/, MEN = /^(?:männern?|men)$/, WOMAN = /^(?:frau|woman)$/, WOMEN = /^(?:frauen|women)$/;
const PEOPLE = /^(?:personen|leuten?|menschen|fremden?|freunden?|singles?|gästen?|überlebenden?|kollegen|passagieren?|bewohnern?|teilnehmern?|mitbewohnern?|people|persons|strangers|friends|guests|survivors|colleagues|passengers|residents|roommates|contestants)$/;
/** Between a number and its noun only describing words may stand: "eine junge Frau", but not "einer von den Männern". */
const LINK = /^(?:der|die|das|den|dem|des|von|vom|dieser|diesen|seiner|ihrer|meiner|unserer|of|the|these|his|her|my|our|und|and|or|oder|in|mit|with)$/;
const MOST = 20;

export function castOf(idea: string): Cast {
  const words = idea.toLowerCase().match(/\p{L}+|\d+|[^\p{L}\d\s]/gu) ?? [];
  let men = 0, women = 0, people = 0;
  words.forEach((word, i) => {
    const n = NUMBERS[word] ?? (/^\d+$/.test(word) ? Number(word) : 0); if (n < 1 || n > MOST) return;
    for (const next of words.slice(i + 1, i + 4)) {
      // Said twice it is still the same people, so the largest number counts and nothing is added up.
      if (n === 1 ? MAN.test(next) : MEN.test(next)) { men = Math.max(men, n); return; }
      if (n === 1 ? WOMAN.test(next) : WOMEN.test(next)) { women = Math.max(women, n); return; }
      if (n > 1 && PEOPLE.test(next)) { people = Math.max(people, n); return; }
      if (LINK.test(next) || next in NUMBERS || !/^\p{L}+$/u.test(next)) return;
    }
  });
  // "A woman moves to a village" names one person, not everybody.
  const named = men + women, all = Math.max(people, people || (men && women) || named > 1 ? named : 0);
  return { total: all ? Math.min(all, MOST) : null, men, women };
}

/** Gives the names an idea mentions to the people it is about. Whoever has a name comes first, so a small number leaves out strangers and not them. */
export function withNames(cast: (Gender | null)[], names: { name: string; gender: Gender }[]): { gender: Gender | null; name: string | null }[] {
  const all = cast.map((gender) => ({ gender, name: null as string | null }));
  for (const n of names) { const free = all.filter((c) => !c.name), c = free.find((x) => x.gender === n.gender) ?? free.find((x) => !x.gender) ?? free[0]; if (c) Object.assign(c, n); }
  return [...all.filter((c) => c.name), ...all.filter((c) => !c.name)];
}

/** One entry per person. The rarer gender comes first, so a smaller number does not drop it. null is up to the model. */
export function slots(idea: string, count: number): (Gender | null)[] {
  const { men, women } = castOf(idea), of = (g: Gender, n: number) => Array.from({ length: n }, () => g);
  const fixed = men < women ? [...of('man', men), ...of('woman', women)] : [...of('woman', women), ...of('man', men)];
  return Array.from({ length: count }, (_, i) => fixed[i] ?? null);
}
