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

/** What a child is called, who it is then, and how old it may be if the idea does not say. */
const KINDS: [RegExp, { gender: Gender | null; ages: [number, number]; many?: RegExp; twins?: true; loose?: true }][] = [
  [/^(?:kind(?:er|ern|es)?|child(?:ren)?|kids?)$/i, { gender: null, ages: [4, 12], many: /^(?:kinder|kindern|children|kids)$/i, loose: true }], [/^(?:zwillingen?|twins)$/i, { gender: null, ages: [4, 12], twins: true, loose: true }],
  [/^(?:sohn(?:es)?|söhnen?|sons?)$/i, { gender: 'man', ages: [4, 14], many: /^(?:söhnen?|sons)$/i }], [/^(?:tochter|töchtern?|daughters?)$/i, { gender: 'woman', ages: [4, 14], many: /^(?:töchtern?|daughters)$/i }],
  [/^(?:Junge[ns]?|Jungs|[Bb]oys?)$/, { gender: 'man', ages: [6, 14], many: /^(?:jungs|boys)$/i }], [/^(?:mädchens?|girls?)$/i, { gender: 'woman', ages: [6, 14], many: /^girls$/i }],
  [/^(?:babys?|babies|säuglinge?n?|neugeborene[sn]?|newborns?)$/i, { gender: null, ages: [0, 0], many: /^(?:babys|babies|säuglingen?)$/i }], [/^(?:kleinkind(?:er|ern|es)?|toddlers?)$/i, { gender: null, ages: [1, 3], many: /^(?:kleinkindern?|toddlers)$/i }],
  [/^(?:teenagern?s?|teens?|jugendliche[rn]?)$/i, { gender: null, ages: [13, 17], many: /^(?:teenagern|teens|teenagers)$/i }], [/^(?:enkel(?:n|s|kind|kinder|kindern)?|grandchild(?:ren)?)$/i, { gender: null, ages: [4, 14], many: /^(?:enkeln|enkelkindern?|grandchildren)$/i }], [/^(?:enkelin|granddaughter)$/i, { gender: 'woman', ages: [4, 14] }], [/^grandson$/i, { gender: 'man', ages: [4, 14] }],
];
const kindOf = (word: string) => KINDS.find(([r]) => r.test(word))?.[1];
/** Only where a family is spoken of does "with children" mean children who are there. */
const FAMILY = /(?<!\p{L})(?:\p{L}*famil(?:ie|ien|y|ies)|ehepaare?s?|(?:eltern|liebes)?paar(?:e|es)?|eheleute|eltern|mutter|vater|mama|papa|oma|opa|großeltern|großmutter|großvater|alleinerziehend\p{L}*|(?:married )?couple|parents?|mother|father|mum|mom|dad|grandm\p{L}+|grandf\p{L}+|grandparents)(?!\p{L})/iu;
/** Words that tie two people to each other without speaking of a family. */
const TIED = /(?<!\p{L})(?:verheirate\p{L}*|verlob\p{L}*|verliebt\p{L}*|geschieden\p{L}*|liiert|ehe(?:frau|mann)|(?:sein|ihr|mein)e?[nrms]? (?:\p{L}+ )?(?:frau|mann|freund(?:in)?)|(?:ein|als) paar|schwestern?|br(?:u|ü)der[ns]?|geschwistern?|söhnen?|söhne|sohn|t(?:o|ö)chtern?|married|engaged|divorced|in love|wife|husband|boyfriend|girlfriend|brothers?|sisters?|siblings?|sons?|daughters?)(?!\p{L})/iu, WHOSE = /(?<!\p{L})\p{Lu}\p{L}+s (?:\p{L}+ )?(?:Frau|Mann|Freund(?:in)?)(?!\p{L})/u;
export const ofFamily = (idea: string) => FAMILY.test(idea) || TIED.test(idea) || WHOSE.test(idea) || childrenIn(idea).length > 0;
/** Whose mother, father, son or daughter somebody is, where the idea says so in plain words: "Tom's mother Hilde", "Hilde, Tom's mother". */
export function bloodIn(idea: string, names: string[]): { child: string; parent: string }[] {
  const one = `(${[...names].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, of = `${one}(?:s|['’]s?)?\\s+(?:\\p{Ll}+\\s+){0,2}`, up = '(?:Mutter|Vater|Mama|Papa|mother|father|mum|mom|dad)', down = '(?:Tochter|Sohn|daughter|son)', out: { child: string; parent: string }[] = [];
  const find = (r: string, child: 1 | 2) => { for (const m of idea.matchAll(new RegExp(`(?<!\\p{L})${r}(?!\\p{L})`, 'gu'))) { const x = { child: m[child]!, parent: m[3 - child]! }; if (x.child !== x.parent && !out.some((o) => o.child === x.child && o.parent === x.parent)) out.push(x); } };
  const age = '(?:\\s*\\(\\d+\\))?(?:,|\\s+ist|\\s+is)\\s+';
  find(`${of}${up}\\s+${one}`, 1); find(`${of}${down}\\s+${one}`, 2); find(`${one}${age}${of}${up}`, 2); find(`${one}${age}${of}${down}`, 1);
  return out;
}
const NONE = /^(?:ohne|kein\p{L}*|without|no|als|as|von|nie|never)$/iu, WISHED = /^(?:woll\p{L}*|will|möcht\p{L}*|wünsch\p{L}*|bekomm\p{L}*|bekam\p{L}*|erwart\p{L}*|krieg\p{L}*|plan\p{L}*|verlor\p{L}*|verlier\p{L}*|adoptier\p{L}*|schwanger|wants?|wish\p{L}*|expect\p{L}*|lost|lose|hopes?|pregnant|adopt\p{L}*)$/iu;
const LEADS = /^(?:mit|samt|und|ihr\p{L}*|sein\p{L}*|der|die|das|den|dem|with|and|her|his|their|the|our|unser\p{L}*|mein\p{L}*|my|deren|dessen)$/iu, ADULT = /^(?:erwachsen\p{L}*|volljährig\p{L}*|adult|grown|grown-up)$/iu;

export type Kid = { gender: Gender | null; ages: [number, number]; age?: number; /** Somebody's child, but grown up. */ adult?: true };
/** The children an idea speaks of. Grown-up sons and daughters are among them, marked as such. */
export function childrenIn(idea: string): Kid[] {
  const noAges = idea.replace(new RegExp(`(?<![\\p{L}\\d])${YEARS}\\s*-?\\s*(?:jährig|monatig)\\p{L}*|(?<![\\p{L}\\d])${YEARS}[- ](?:years?|months?)[- ]old|(?<![\\p{L}\\d])${YEARS}\\s+Monate?\\s+alte\\p{L}*`, 'giu'), (m) => ' '.repeat(m.length));
  const words = [...noAges.matchAll(/\p{L}+|\d+|[^\p{L}\d\s]/gu)].map((m) => ({ s: m[0], at: m.index })), family = FAMILY.test(idea);
  const found: { kind: NonNullable<ReturnType<typeof kindOf>>; n: number; adult: boolean; ages: number[] }[] = [];
  words.forEach(({ s, at }, i) => {
    const kind = kindOf(s); if (!kind) return;
    // "Junge Frau" at the start of a sentence is no boy.
    if (/^Junge[ns]?$/.test(s) && /^\p{L}/u.test(words[i + 1]?.s ?? '') && MEMBER.test(words[i + 1]!.s)) return;
    let n = 0, adult = false, led = false;
    for (let k = i - 1; k >= Math.max(0, i - 4); k--) {
      const b = words[k]!.s; if (!/^[\p{L}\d]+$/u.test(b)) break;
      if (NONE.test(b)) return; if (WISHED.test(b)) return;
      if (ADULT.test(b)) adult = true; if (LEADS.test(b)) led = true;
      const x = NUMBERS[b.toLowerCase()] ?? (/^\d+$/.test(b) ? Number(b) : 0); if (!n && x >= 1 && x <= MOST) { n = x; if (NONE.test(words[k - 1]?.s ?? '') || WISHED.test(words[k - 1]?.s ?? '') || WISHED.test(words[k - 2]?.s ?? '')) return; break; }
      if (LEADS.test(b) && !/^(?:ihr|sein|her|his|their|unser|mein|my|our|die|der|den|dem|das|the)/i.test(b)) break;
    }
    // "Two families with two children each"
    if (n && (/^(?:je|jeweils)$/i.test(words[i - 2]?.s ?? '') || /^each$/i.test(words[i + 1]?.s ?? ''))) n *= familiesIn(idea);
    const many = !!kind.many?.test(s), next = words.slice(i + 1, i + 4).map((x) => x.s);
    if (next.some((x) => /^(?:bekomm\p{L}*|krieg\p{L}*|erwart\p{L}*|haben|have|want\p{L}*)$/iu.test(x)) && !n) return;
    if (!n) { const named = /^\p{Lu}\p{L}+$/u.test(next[0] ?? '') && !kindOf(next[0]!); if (!kind.twins && !(led && (family || named))) return; n = kind.twins ? 2 : many ? 2 : 1; } else if (kind.twins) n = 2;
    found.push({ kind, n: Math.min(n, MOST), adult, ages: listed(idea.slice(at + s.length)) });
  });
  // Said twice it is still the same child: of each kind the largest number counts, and "two children" are the son and the daughter.
  const of = (l: typeof found) => { const best = [...l].sort((a, b) => b.n - a.n)[0]; return best ? Array.from({ length: best.n }, (_, i): Kid => { const ages = l.find((x) => x.ages.length >= best.n)?.ages ?? l.find((x) => x.ages.length)?.ages ?? [], age = ages[i]; return { gender: best.kind.gender, ages: best.kind.ages, ...(age !== undefined && { age }), ...(best.adult || (age ?? 0) >= 18 ? { adult: true as const } : {}) }; }) : []; };
  const boys = of(found.filter((x) => x.kind.gender === 'man')), girls = of(found.filter((x) => x.kind.gender === 'woman')), small = [[0, 0], [1, 3], [13, 17]].flatMap(([lo]) => of(found.filter((x) => !x.kind.gender && !x.kind.loose && x.kind.ages[0] === lo))), grand = of(found.filter((x) => !x.kind.gender && !x.kind.loose && x.kind.ages[0] === 4));
  const sure = [...boys, ...girls, ...small, ...grand], any = of(found.filter((x) => x.kind.loose));
  for (const [i, k] of any.entries()) if (i >= sure.length) sure.push(k); else if (k.age !== undefined && sure[i]!.age === undefined) { sure[i]!.age = k.age; if (k.age >= 18) sure[i]!.adult = true; }
  // "eine 6-jährige Tochter", "ein 16-jähriger Ausreißer", "a nine months old baby"
  const small_ = [...idea.matchAll(new RegExp(`(?<![\\p{L}\\d])${YEARS}(?:\\s*-?\\s*monatig\\p{L}*|\\s+Monate?\\s+alte?\\p{L}*|[- ]months?[- ]old)`, 'giu'))].map((m) => ({ age: Math.floor((AGES[m[1]!.toLowerCase()] ?? Number(m[1])) / 12), gender: null as Gender | null }));
  for (const u of [...unnamed(idea, new Set()).filter((x) => x.age < 18 || sure.some((k) => k.gender && k.gender === x.gender && k.age === undefined && BORN.test(x.noun))), ...small_]) {
    const k = sure.find((x) => x.age === undefined && (!u.gender || x.gender === u.gender)) ?? sure.find((x) => x.age === undefined && !x.gender) ?? (sure.some((x) => x.age === u.age) ? null : undefined);
    if (k) { k.age = u.age; k.gender ??= u.gender; if (u.age >= 18) k.adult = true; } else if (k === undefined && u.age < 18) sure.push({ gender: u.gender, ages: [u.age, u.age], age: u.age });
  }
  return sure.slice(0, MOST);
}
/** How many families or couples there are. */
const familiesIn = (idea: string) => { const m = /(?<![\p{L}\d])(\p{L}+|\d+)\s+(?:\p{Ll}+\s+)?(?:familien|ehepaaren?|paaren?|families|couples)(?!\p{L})/iu.exec(idea), n = m ? NUMBERS[m[1]!.toLowerCase()] ?? Number(m[1]) : 1; return n >= 1 && n <= 6 ? n : 1; };
/** "(6 und 14)", ", 6 und 14 Jahre alt", " im Alter von 6 und 14 Jahren", " Lena, 6" behind a word for children. */
function listed(rest: string): number[] {
  const m = new RegExp(`^(?:\\s+\\p{Lu}[\\p{L}-]+)?\\s*(?:[,(:]|im Alter von|aged?|ages|(?:sind|are|ist|is)(?!\\p{L}))\\s*(?:erst|gerade|schon|only|just)?\\s*(${YEARS}(?:(?:\\s*,\\s*|\\s*,?\\s+(?:und|and)\\s+)${YEARS})*)(?:\\s*(?:Jahren?|years?)|\\s*[).;,!?]|\\s*$|(?<=(?:aged?|ages|im Alter von)\\s[^.;()]*)(?!\\p{L}))`, 'u').exec(rest); if (!m) return [];
  return m[1]!.split(/\s*,\s*|\s+(?:und|and)\s+/).map((x) => AGES[x.trim().toLowerCase()] ?? Number(x)).filter((x) => Number.isFinite(x) && x <= OLDEST);
}

/** Mothers, fathers and couples are people as well, and a family with children has two parents unless the idea says otherwise. */
function parentsIn(idea: string, kids: Kid[]): { men: number; women: number; open: number } {
  const has = (s: string) => new RegExp(`(?<!\\p{L})(?:${s})(?!\\p{L})`, 'iu').test(idea), same = has('schwul\\p{L}*|lesbisch\\p{L}*|homosexuell\\p{L}*|gay|lesbian|same-sex|gleichgeschlechtlich\\p{L}*');
  const women = Number(has('mutter|mama|mother|mum|mom')), men = Number(has('vater|papa|father|dad')), old = has('großeltern|grandparents'), granny = Number(old || has('oma|großmutter|grandmother|grandma')), grandpa = Number(old || has('opa|großvater|grandfather|grandpa')), n = familiesIn(idea), alone = has('alleinerziehend\\p{L}*|single (?:mother|father|parent|mum|mom|dad)|witwer?|widow(?:er)?');
  const pair = has('ehepaar(?:e|en|es|s)?|eheleute|elternpaar|eltern|(?:ein|einem|dem|das|junges|jungen|altes) (?:\\p{L}+ )?(?:liebes)?paar|parents|couples?') || n > 1 || (!alone && !women && !men && kids.length > 0 && has('\\p{L}*familien?|\\p{L}*family')), both = pair ? n : 0;
  return pair && same && !men && !women ? { men: grandpa, women: granny, open: 2 } : { men: Math.max(men, both) + grandpa, women: Math.max(women, both) + granny, open: alone && !women && !men && kids.length ? 1 : 0 };
}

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
  const kids = childrenIn(idea), family = parentsIn(idea, kids); men = Math.max(men, family.men); women = Math.max(women, family.women);
  for (const k of kids) if (k.adult) { if (k.gender === 'man') men++; else if (k.gender === 'woman') women++; else family.open++; }
  // "A woman moves to a village" names one person, not everybody.
  const grown = men + women + family.open, little = kids.filter((k) => !k.adult), named = grown || !little.some((k) => k.gender && k.ages[0] === 4) ? grown + little.length : 0, all = Math.max(people, people || (men && women) || named > 1 ? named : 0);
  return { total: all ? Math.min(all, MOST) : null, men, women };
}

const CALLED = /(?<!\p{L})(\p{L}*(?:frau|mädchen|tochter|schwester|mutter|witwe|ärztin|woman|girl|daughter|sister|mother|widow)|\p{L}*(?:mann|junge|sohn|bruder|vater|witwer|man|boy|son|brother|father|widower))(?:,?\s+(?:namens|named|called|heißt|mit (?:dem )?Namen|(?:who|that) is called|is (?:called|named)))\s+(\p{Lu}\p{Ll}+)/giu, HERS = /(?:frau|mädchen|tochter|schwester|mutter|witwe|ärztin|woman|girl|daughter|sister|mother|widow)$/iu;
/** Whoever the idea introduces in so many words: "a young woman called Lena". The model now and then overlooks even them, and then everybody looks for somebody who is not there. */
export const introduced = (idea: string): { name: string; gender: Gender }[] => [...idea.matchAll(CALLED)].filter((m) => /^\p{Lu}/u.test(m[2]!)).map((m) => ({ name: m[2]!, gender: HERS.test(m[1]!) ? 'woman' : 'man' }));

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

/** Every age somebody can have here, as a number or in words: "52", "zweiundfünfzig", "fifty-two". */
const OLDEST = 110;
const AGES: Record<string, number> = { ...Object.fromEntries(Object.entries(NUMBERS).filter(([, n]) => n > 1 && n < 20)), hundert: 100 };
const ONES = ['', 'einund', 'zweiund', 'dreiund', 'vierund', 'fünfund', 'sechsund', 'siebenund', 'achtund', 'neunund'], UNITS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
['zwanzig twenty', 'dreißig thirty', 'vierzig forty', 'fünfzig fifty', 'sechzig sixty', 'siebzig seventy', 'achtzig eighty', 'neunzig ninety'].forEach((pair, i) => { const [de, en] = pair.split(' ') as [string, string]; for (let n = 0; n < 10; n++) { AGES[ONES[n] + de] = 20 + 10 * i + n; AGES[n ? `${en}-${UNITS[n]}` : en] = 20 + 10 * i + n; } });
const YEARS = `(\\d{1,3}|${Object.keys(AGES).sort((a, b) => b.length - a.length).join('|')})`;
/** What makes a number an age: "years old" behind it, or nothing more at all. "20 knives" and "20 years in prison" are none. */
const OLD = '(?:\\s*(?:Jahre?|years?)\\s+(?:alt|old)(?!\\p{L})|\\s*-?\\s*jährig|[- ]years?[- ]old|(?:\\s*(?:Jahre?|years?))?\\s*(?:[;:!?)\\]\\n]|,(?!\\d)|\\.(?!\\d|\\s*(?:Jan|Feb|Mär|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez|Stock|Etage|Geburtstag|Tag))|[–-]\\s|$|(?=\\s(?:und|and|sowie)\\s)))';
const ABOUT = '(?:(?:[Aa]lter|[Aa]ged?|ist|is|schon|gerade|erst|etwa|ungefähr|rund|circa|ca\\.|about|around|already|only|just)\\s*:?\\s+)*';
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const years = (s: string | undefined) => { const n = s ? AGES[s.toLowerCase()] ?? Number(s) : NaN; return n >= 0 && n <= OLDEST ? n : null; };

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
/** Words that say whose child somebody is. */
const BORN = /^(?:sohn|söhne|tochter|töchter|son|daughter)/i, MEMBER = /^(?:frau|mann|männ|leute|paar|ehe|dame|mensch|herr|erwachs|familie|eltern|mutter|vater|ärzt|arzt)/i;
/** The ages of people without a name: "ein 70-jähriger Arzt", "zwei 30-jährige Frauen", "a man (45)". */
function unnamed(idea: string, taken: Set<number>): { age: number; gender: Gender | null; noun: string }[] {
  const of = (noun: string) => { const n = noun.toLowerCase(), kid = kindOf(noun); return MAN.test(n) || MEN.test(n) ? 'man' as const : WOMAN.test(n) || WOMEN.test(n) ? 'woman' as const : kid?.gender ?? null; };
  const all: { age: number; gender: Gender | null; noun: string }[] = [];
  for (const m of idea.matchAll(new RegExp(`(?:(?<!\\p{L})(\\p{L}+|\\d+)\\s+)?(?<![\\p{L}\\d])${YEARS}(?:\\s*-?\\s*jährige([nrsm]?)|[- ]years?[- ]old)\\s+(\\p{L}+)`, 'dgu'))) {
    const age = years(m[2]), before = (m[1] ?? '').toLowerCase(), end = m[3], n = NUMBERS[before] ?? (/^\d+$/.test(before) ? Number(before) : 1); if (age === null || taken.has(m.indices![2]![0]) || THING.test(m[4]!)) continue;
    // German says it in the ending: "ein 70-jähriger", "eine 30-jährige".
    const gender = of(m[4]!) ?? (end === undefined || kindOf(m[4]!) ? null : /^(?:einen|dem|den|einem)$/.test(before) || end === 'r' && before === 'ein' || before === 'der' && !end ? 'man' : /^einer?$/.test(before) && before !== 'ein' || before === 'die' && !end ? 'woman' : null);
    for (let i = 0; i < Math.min(n, MOST); i++) all.push({ age, gender, noun: m[4]! });
  }
  for (const m of idea.matchAll(new RegExp(`(?<!\\p{L})(Mann|Frau|man|woman)\\s*[,(]\\s*${YEARS}${OLD}`, 'gu'))) { const age = years(m[2]); if (age !== null) all.push({ age, gender: of(m[1]!), noun: m[1]! }); }
  return all;
}

export type Seat = { gender: Gender | null; name: string | null; age?: number; /** Under 18, and between these ages if the idea gives none. */ child?: [number, number] };
/** Gives everybody the age the idea gives them, first those with a name, then the others. Whoever has one comes before those the idea says nothing about. */
export function withAges(cast: { gender: Gender | null; name: string | null }[], idea: string): Seat[] {
  const names = cast.flatMap((c) => (c.name ? [c.name] : [])), all: Seat[] = cast.map((c) => { const age = c.name ? ageOf(idea, c.name, names) : null; return { ...c, ...(age !== null && age >= 18 && { age }) }; });
  const rest = unnamed(idea, new Set(names.flatMap((n) => agesOf(idea, n, names).map((x) => x.at)))).filter((x) => x.age >= 18).map(({ age, gender }) => ({ age, gender }));
  for (const r of rest) { const free = all.filter((c) => !c.name && !c.age), c = free.find((x) => r.gender && x.gender === r.gender) ?? free.find((x) => !x.gender || !r.gender); if (c) Object.assign(c, { age: r.age, gender: c.gender ?? r.gender }); }
  return [...all.filter((c) => c.name), ...all.filter((c) => !c.name && c.age), ...all.filter((c) => !c.name && !c.age)];
}

/** "ihre Tochter Lena", "Lena, die kleine Tochter": whether the idea calls somebody a child. */
const childNamed = (idea: string, name: string) => { const n = escaped(name); return [...idea.matchAll(new RegExp(`(?<before>\\p{L}+)\\s+(?:(?:namens|named|called|heißt)\\s+)?${n}(?!\\p{L})|(?<!\\p{L})${n}\\s*,?\\s+(?:(?:ist|is)\\s+)?(?:ihre?|seine?|der|die|das|eine?|her|his|their|the|an?)\\s+(?:\\p{Ll}+\\s+)?(?<after>\\p{L}+)`, 'gu'))].some((m) => !!kindOf(m.groups!.before ?? m.groups!.after ?? '') && !/erwachsene\p{L}*\s+\p{L}+\s*$|(?:adult|grown)\s+\p{L}+\s*$/iu.test(idea.slice(0, m.index + (m.groups!.before?.length ?? 0)))); };

/** Everybody the idea speaks of, grown people first. Nobody is under 18 unless the idea says so, and at least one person is not, unless it speaks of children only. */
export function seats(idea: string, count: number, names: { name: string; gender: Gender }[]): Seat[] {
  const all = names.map((n) => n.name), age = (n: string) => ageOf(idea, n, all), young = names.filter((n) => { const a = age(n.name); return a === null ? childNamed(idea, n.name) : a < 18; }), old = names.filter((n) => !young.includes(n));
  const kids = childrenIn(idea).filter((k) => !k.adult), seats: Seat[] = kids.map((k) => ({ gender: k.gender, name: null, child: k.ages, ...(k.age !== undefined && { age: k.age }) }));
  for (const n of young) {
    const a = age(n.name), free = seats.filter((s) => !s.name), fits = (s: Seat) => !s.gender || s.gender === n.gender;
    let s = (a === null ? undefined : free.find((x) => x.age === a && fits(x))) ?? free.find((x) => (x.age === undefined || a === null) && x.gender === n.gender) ?? free.find((x) => (x.age === undefined || a === null) && !x.gender);
    if (!s) seats.push(s = { gender: n.gender, name: null, child: [4, 14] });
    Object.assign(s, n, a !== null && { age: a });
  }
  // Those with a name stay when there are fewer places than children.
  const room = old.length || castOf(idea).men + castOf(idea).women || !kids.length ? count - 1 : count, little = [...seats.filter((s) => s.name), ...seats.filter((s) => !s.name)].slice(0, count === 1 && !old.length && seats.length ? 1 : Math.max(0, room));
  return [...withAges(withNames(slots(idea, count - little.length), old), idea), ...little];
}
