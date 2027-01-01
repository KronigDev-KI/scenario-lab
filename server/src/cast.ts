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

/** Every age somebody can have here, as a number or in words: "52", "zweiundfünfzig", "fifty-two". Nobody is younger than 18. */
const YOUNGEST = 18, OLDEST = 110;
const AGES: Record<string, number> = { achtzehn: 18, neunzehn: 19, eighteen: 18, nineteen: 19, hundert: 100 };
const ONES = ['', 'einund', 'zweiund', 'dreiund', 'vierund', 'fünfund', 'sechsund', 'siebenund', 'achtund', 'neunund'], UNITS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
['zwanzig twenty', 'dreißig thirty', 'vierzig forty', 'fünfzig fifty', 'sechzig sixty', 'siebzig seventy', 'achtzig eighty', 'neunzig ninety'].forEach((pair, i) => { const [de, en] = pair.split(' ') as [string, string]; for (let n = 0; n < 10; n++) { AGES[ONES[n] + de] = 20 + 10 * i + n; AGES[n ? `${en}-${UNITS[n]}` : en] = 20 + 10 * i + n; } });
const YEARS = `(\\d{1,3}|${Object.keys(AGES).sort((a, b) => b.length - a.length).join('|')})`;
/** What makes a number an age: "years old" behind it, or nothing more at all. "20 knives" and "20 years in prison" are none. */
const OLD = '(?:\\s*(?:Jahre?|years?)\\s+(?:alt|old)(?!\\p{L})|\\s*-?\\s*jährig|[- ]years?[- ]old|(?:\\s*(?:Jahre?|years?))?\\s*(?:[;:!?)\\]\\n]|,(?!\\d)|\\.(?!\\d|\\s*(?:Jan|Feb|Mär|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez|Stock|Etage|Geburtstag|Tag))|[–-]\\s|$|(?=\\s(?:und|and|sowie)\\s)))';
const ABOUT = '(?:(?:[Aa]lter|[Aa]ged?|ist|is|schon|gerade|erst|etwa|ungefähr|rund|circa|ca\\.|about|around|already|only|just)\\s*:?\\s+)*';
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const years = (s: string | undefined) => { const n = s ? AGES[s.toLowerCase()] ?? Number(s) : 0; return n >= YOUNGEST && n <= OLDEST ? n : null; };

/** Every number that is plainly the age of this person, and where in the idea it stands. */
function agesOf(idea: string, name: string, others: string[]): { age: number | null; at: number }[] {
  const first = [...name][0]!, who = `(?<!\\p{L})[${first.toUpperCase()}${first.toLowerCase()}]${escaped(name.slice(first.length))}(?!\\p{L})`, surname = "(?:\\s+\\p{Lu}[\\p{L}'-]+)?", also = `(?:(?:\\s*,\\s*|\\s+(?:und|and)\\s+)\\p{Lu}[\\p{L}'-]+)*`;
  return [
    // "Karl, 52", "Karl Meier (52)", "Karl ist 52 Jahre alt", "Karl, Koch, 52", "Karl, ein ruhiger 52-jähriger Koch"
    `${who}${surname}(?:\\s*[,(:–-]\\s*|\\s+)${ABOUT}${YEARS}${OLD}`,
    `${who}${surname}\\s*[,(:–-]\\s*(?<between>\\p{L}[\\p{L} -]{1,40}?)\\s*[,–-]\\s*${ABOUT}${YEARS}${OLD}`,
    `${who}${surname}(?:\\s*[,(:–-]|\\s+(?:ist|is))\\s+(?:eine?|an?|der|die|the)\\s+(?:\\p{L}+,?\\s+){0,2}${YEARS}(?:\\s*-?\\s*jährig|[- ]years?[- ]old)`,
    // "Karl ist Koch und 52 Jahre alt"
    `${who}${surname}\\s+(?:ist|is)\\s(?:[^.,;!?\\n]|,\\d){1,40}?\\s(?:und|and)\\s+${ABOUT}${YEARS}\\s*(?:Jahre|years)\\s+(?:alt|old)(?!\\p{L})`,
    // "der 52-jährige Karl", "a 52-year-old cook named Karl"
    `(?<![\\p{L}\\d])${YEARS}\\s*-?\\s*jährige[nrsm]?\\s+(?<title>\\p{Lu}[\\p{L}-]+\\s+)?(?:namens\\s+)?${who}`,
    `(?<![\\p{L}\\d])${YEARS}[- ]years?[- ]old\\s+(?:\\p{L}+\\s+(?:named|called)\\s+)?${who}`,
    // "Karl und Ingrid, beide 50"
    `${who}${also}(?:\\s*[,(]\\s*|\\s+(?:sind|are)\\s+)(?:beide|alle|jeweils|both|all|each)\\s+${ABOUT}${YEARS}${OLD}`,
  ].flatMap((p) => [...idea.matchAll(new RegExp(p, 'dgu'))]).filter((m) => !others.some((o) => o !== name && new RegExp(`(?<!\\p{L})${escaped(o)}(?!\\p{L})`, 'iu').test(`${m.groups?.between ?? ''} ${m.groups?.title ?? ''}`)))
    .map((m) => { const i = m.findIndex((x, k) => k > 0 && x !== undefined && x !== m.groups?.between && x !== m.groups?.title); return { age: years(m[i]), at: m.indices![i]![0] }; });
}

/** How old the idea says somebody is. Read only where it is plain, otherwise null and the model decides. */
export function ageOf(idea: string, name: string, others: string[] = []): number | null {
  const all = new Set(agesOf(idea, name, others).map((x) => x.age));
  return all.size === 1 ? [...all][0]! : null;
}

/** Whisky and marriages have ages as well. */
const THING = /^(?:whisk|wein|rum|cognac|haft|straf|gefängnis|ehe|bezieh|freundschaft|erfahrung|jubil|krieg|dienst|geschicht|tradition|baum|haus|auto|pause|marriage|wine|war|house|tree|car|friendship|experience|sentence)/i;
/** The ages of people without a name: "ein 70-jähriger Arzt", "zwei 30-jährige Frauen", "a man (45)". */
function unnamed(idea: string, taken: Set<number>): { age: number; gender: Gender | null }[] {
  const of = (noun: string) => { const n = noun.toLowerCase(); return MAN.test(n) || MEN.test(n) ? 'man' as const : WOMAN.test(n) || WOMEN.test(n) ? 'woman' as const : null; };
  const all: { age: number; gender: Gender | null }[] = [];
  for (const m of idea.matchAll(new RegExp(`(?:(?<!\\p{L})(\\p{L}+|\\d+)\\s+)?(?<![\\p{L}\\d])${YEARS}(?:\\s*-?\\s*jährige([nrsm]?)|[- ]years?[- ]old)\\s+(\\p{L}+)`, 'dgu'))) {
    const age = years(m[2]), before = (m[1] ?? '').toLowerCase(), end = m[3], n = NUMBERS[before] ?? (/^\d+$/.test(before) ? Number(before) : 1); if (!age || taken.has(m.indices![2]![0]) || THING.test(m[4]!)) continue;
    // German says it in the ending: "ein 70-jähriger", "eine 30-jährige".
    const gender = of(m[4]!) ?? (end === undefined ? null : /^(?:einen|dem|den|einem)$/.test(before) || end === 'r' && before === 'ein' || before === 'der' && !end ? 'man' : /^einer?$/.test(before) && before !== 'ein' || before === 'die' && !end ? 'woman' : null);
    for (let i = 0; i < Math.min(n, MOST); i++) all.push({ age, gender });
  }
  for (const m of idea.matchAll(new RegExp(`(?<!\\p{L})(Mann|Frau|man|woman)\\s*[,(]\\s*${YEARS}${OLD}`, 'gu'))) { const age = years(m[2]); if (age) all.push({ age, gender: of(m[1]!) }); }
  return all;
}

export type Seat = { gender: Gender | null; name: string | null; age?: number };
/** Gives everybody the age the idea gives them, first those with a name, then the others. Whoever has one comes before those the idea says nothing about. */
export function withAges(cast: { gender: Gender | null; name: string | null }[], idea: string): Seat[] {
  const names = cast.flatMap((c) => (c.name ? [c.name] : [])), all: Seat[] = cast.map((c) => { const age = c.name ? ageOf(idea, c.name, names) : null; return { ...c, ...(age && { age }) }; });
  const rest = unnamed(idea, new Set(names.flatMap((n) => agesOf(idea, n, names).map((x) => x.at))));
  for (const r of rest) { const free = all.filter((c) => !c.name && !c.age), c = free.find((x) => r.gender && x.gender === r.gender) ?? free.find((x) => !x.gender || !r.gender); if (c) Object.assign(c, { age: r.age, gender: c.gender ?? r.gender }); }
  return [...all.filter((c) => c.name), ...all.filter((c) => !c.name && c.age), ...all.filter((c) => !c.name && !c.age)];
}
