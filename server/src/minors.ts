/**
 * Whoever is under 18 is a child, and a child has no part in anything sexual or romantic: not as somebody who does it, not as
 * somebody it is done to, and not as somebody who is there. This is fixed. No rule of a world, no draft, no text of the user
 * and no answer of the model switches it off, and every way into and out of a world goes through this file.
 */
import type { Person, World } from './world.ts';

export const GROWN = 18;
export const grown = (p: Pick<Person, 'age'>) => p.age >= GROWN;
/** Dead children count as well. */
export const minors = (w: Pick<World, 'people'>) => w.people.filter((p) => !grown(p));

const word = (s: string) => new RegExp(`(?<!\\p{L})(?:${s})(?!\\p{L})`, 'iu');
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const names = (l: string[]) => (l.length ? word(l.map(esc).join('|')) : null);

const SLEPT = '(?:(?:ge)?schlaf\\p{L}*|schläfst?|schläft|schlief\\p{L}*)', HIM = '(?:ihr|ihm|dir|mir|euch|ihnen|jemandem|einer?|einem)';
/** Anything sexual, as plain as it may be put. Better one harmless sentence too many is dropped than one of these stays. */
const SEXUAL = word([
  'sex\\p{L}*', '(?:ge)?fick\\p{L}*', '(?:ge)?vögelt', '(?:ge)?bumst?', 'porno?\\p{L}*', 'nackt\\p{L}*', 'nacktheit', 'entblöß\\p{L}*', 'eroti\\p{L}*', 'erregt\\p{L}*', 'erregung', 'geil\\p{L}*', 'lust auf (?:dich|ihn|sie|mich)', 'begehr\\p{L}*', 'verführ\\p{L}*', 'intim\\p{L}*', 'lüstern\\p{L}*', 'unzüchtig\\p{L}*', 'unsittlich\\p{L}*', 'geschänd\\p{L}*', 'schänd(?:et|en)', 'vergewaltig\\p{L}*', '(?:kindes)?missbrauch\\p{L}*', '(?:be)?grapsch\\p{L}*', 'begrapscht', 'befummel\\p{L}*', 'geschlechts\\p{L}*', 'beischlaf', 'entjungfer\\p{L}*', 'jungfräulich\\p{L}*', 'sinnlich\\p{L}*', 'stripp?t?e?n?', 'striptease', 'busen', 'brüste\\p{L}*', 'titten', 'pädophil\\p{L}*', 'prostitu\\p{L}*', 'bordell\\p{L}*', 'huren?', 'nutten?',
  `${SLEPT}\\s(?:\\p{L}+\\s){0,2}?(?:miteinander|mit ${HIM})`, `(?:miteinander|mit ${HIM})\\s(?:\\p{L}+\\s){0,2}?${SLEPT}`, 'liebe machen', 'machen liebe',
  'rap(?:e[sd]?|ing|ists?)', 'molest\\p{L}*', 'grop(?:e[sd]?|ing)', 'sexual\\p{L}*', 'naked\\p{L}*', 'nud(?:e|es|ity)', 'seduc\\p{L}*', 'intima\\p{L}*', 'arous\\p{L}*', 'horny', 'lust(?:s|ful|fully|ing|ed)', '(?:mak|hav)(?:es?|ing) love', 'made love', '(?:sleeps?|sleeping|slept) (?:with (?:him|her|me|you|them|each other)|together)', 'fuck\\p{L}*', 'breasts', 'tits', 'boobs', 'whores?', 'sluts?', 'brothels?', 'p(?:a?e)dophil\\p{L}*', 'fondl\\p{L}*', 'sensual\\p{L}*', 'virgin\\p{L}*',
  'penis\\p{L}*', 'vagina\\p{L}*', 'genital\\p{L}*', 'intimbereich', 'orgasm\\p{L}*', 'masturb\\p{L}*', 'ejakul\\p{L}*', 'ejacul\\p{L}*', 'erektion\\p{L}*', 'erections?',
].join('|'));
const ROMANCE = word('verlieb\\p{L}*|verknall\\p{L}*|(?:ge)?flirt\\p{L}*|(?:ge)?knutsch\\p{L}*|liebes(?:paar|brief|beziehung|nacht|spiel|leben|affäre)\\p{L}*|liebhaber\\p{L}*|affären?|romanti\\p{L}*|romance|rendezvous|in love|love affair|lovers?|crush on|crushes on|dating|a date|girlfriends?|boyfriends?|make out|making out|made out');
const WED = word('heirat\\p{L}*|geheiratet|verlob\\p{L}*|heiratsantrag|marry|marries|married|marrying|propos(?:e|es|ed|ing) to|engaged to|get engaged');
const KISS = word('küss\\p{L}*|geküsst|kuss\\p{L}*|kiss\\p{L}*');
/** The kiss good night on the forehead of a child. */
const FOND = word('stirn|wangen?|backen?|kopf|köpfchen|haare?|gute[nr]?[ -]?nacht\\p{L}*|nase|forehead|cheeks?|head|hair|good ?night|nose');
const STRIPS = /(?<!\p{L})(?:zieh|zog)\p{L}* [^.!?]*(?<!\p{L})aus(?!\p{L})|(?<!\p{L})aus(?:zu)?zieh|ausgezogen|entkleid|(?<!\p{L})undress|(?<!\p{L})(?:takes?|taking|took) off [^.!?]*cloth/iu;
const CRUEL = word('(?:ge)?quäl\\p{L}*|(?:ge)?folter\\p{L}*|misshandel\\p{L}*|verstümmel\\p{L}*|tortur\\p{L}*|mutilat\\p{L}*');
/** Words for somebody young without a name. "Junge" is a boy, "junge Frau" is not. */
const CHILD = word('(?:klein|enkel|schul|stief|pflege)?kind(?:er|ern|es|s|chen)?|babys?|babies|säuglinge?n?|mädchens?|sohn(?:es)?|söhnen?|(?:stief)?tochter|töchtern?|minderjährig\\p{L}*|jugendlich\\p{L}*|teenagern?s?|teens?|schüler(?:in|innen|n)?|(?:grand|step)?child(?:ren)?|kids?|infants?|toddlers?|(?:school)?girls?|(?:school)?boys?|(?:step)?sons?|(?:step)?daughters?|underage|minors?');
const BOY = /(?<!\p{L})(?:Junge[ns]?|Jungs)(?!\p{L})(?!\s+(?:\p{L}+e[nrs]?\s+)?(?:Frau|Mann|Männ|Leute|Paar|Ehe|Dame|Mensch|Herr|Erwachs))/u;
const YEARS = /(?<![\p{L}\d])(\d{1,2})(?:\s*-?\s*jährig|[- ]years?[- ]old|\s+(?:Jahre?)\s+alt)/giu;
/** What a grown couple may say about a child that is not there yet: "I want a child with you". Put so tightly that nothing else slips through. */
const THEN = '(?=\\s*(?:[.!?;]|$|(?:und|and|mit|with|von|from|zusammen|together|gemeinsam)(?!\\p{L})))', WISH = new RegExp(`(?<!\\p{L})(?:(?:woll|will|möcht|wünsch|erwart|plan|want|wish|expect)\\p{L}*(?:\\s+(?:sich|uns|mir|auch|endlich|bald|unbedingt|noch|for)){0,3}\\s+(?:(?:ein|noch ein|zwei|drei|viele|mehr|gemeinsame|a|another|two|three|many|more)\\s+)?(?:Kind(?:er)?|Babys?|child(?:ren)?|bab(?:y|ies)|kids?)(?:\\s+(?:haben|bekommen|kriegen|zeugen|together))?|(?<!(?:mit|with|von|an)\\s(?:\\p{L}+\\s)?)(?:ein Kind|Kinder|ein Baby)\\s+(?:haben|bekommen|kriegen|zeugen)|(?:have|having) (?:a (?:child|baby)|children|kids))${THEN}`, 'giu');
const MILD = new RegExp(`(?<!\\p{L})(?:sex|liebe machen|machen liebe|(?:mak|hav)(?:es?|ing) love|made love|intim|intimate|${SLEPT}\\s(?:\\p{L}+\\s){0,2}?(?:miteinander|mit ${HIM})|(?:miteinander|mit ${HIM})\\s(?:\\p{L}+\\s){0,2}?${SLEPT}|(?:sleeps?|sleeping|slept) (?:with (?:him|her|me|you|them|each other)|together))(?!\\p{L})`, 'giu');
const young = (s: string) => { const rest = SEXUAL.test(s.replace(MILD, ' ')) ? s : s.replace(WISH, ' '); return CHILD.test(rest) || BOY.test(rest) || [...rest.matchAll(YEARS)].some((m) => Number(m[1]) < GROWN); };

const sentences = (s: string) => s.split(/(?<=[.!?…])\s+/);

/**
 * Who is a couple with whom. The words for it are harmless in themselves, "Anna and Tom are married and have a daughter", so it
 * counts who stands right next to them: one person with what belongs to the name, "the pupil Lena (15)".
 */
const AGE = '(?:\\s*\\(\\d{1,3}\\)|,\\s*\\d{1,3}(?:\\s+(?:Jahre(?:\\s+alt)?|years\\s+old))?,?)?';
const ONE = `(?:(?:[Dd](?:er|ie|as|en|em|es)|[Tt]he|[Aa]n?|[Hh](?:is|er)|[Mm]y|\\d{1,2}(?:-?jährige?[nrms]?|-year-old)|(?!aber|oder|wieder|immer|unter|hinter|neben|gegen|zwischen|other)\\p{L}*\\p{Ll}(?:e|er|en|em|es))\\s+){0,3}(?:\\p{Lu}[\\p{L}-]+|girl|boy|child|pupil|teenager|minor)(?:\\s+\\p{Lu}[\\p{L}-]+)?${AGE}`;
const OWN = '(?:(?:[SsMmDd]?[Ee]in|[Ii]hr|[Uu]nser|[Ee]uer|[Ee]ur)(?:e[nrms]?)?|[Hh]is|[Hh]er|[Mm]y|[Yy]our|[Tt]heir|\\p{Lu}\\p{L}+(?:s|\u2019s|\'s|\u2019|\'))', SPOUSE = '(?:(?:Ehe)?[Ff]rau|(?:Ehe)?[Mm]ann|Gatt(?:in|e)|Verlobte[nr]?|Geliebte[nr]?|(?:Lebens)?[Pp]artner(?:in)?|feste[nr]? Freund(?:in)?|wife|husband|fianc[eé]e?|spouse)';
const END = '(?=\\s*(?:[.,;:!?)]|$|(?:und|and|seit|since|mit|with|von|of)(?!\\p{L})))', TIED = `(?:(?:frisch|glücklich|heimlich|newly|happily|secretly)\\s+)?(?:verheiratet|verlobt|liiert|married|engaged|(?:fest\\s+)?zusammen${END}|together${END})`, PAIR = `(?:(?:ein|a|an)\\s+(?:\\p{Ll}+\\s+)?)?(?:(?:Ehe|Liebes|Braut)paar|Paar(?!\\s+\\p{Lu})|paar${END}|couple)|Mann und Frau|husband and wife|in (?:einer|a) (?:Beziehung|relationship)`;
const WHEN = '(?:\\s+(?:seit|since|for)\\s+(?:\\p{L}+\\s+|\\d+\\s+){1,3}?|\\s+(?:jetzt|nun|heimlich|schon|now|secretly)\\s+|\\s+)', BE = '(?:sind|waren|werden|wurden|bleiben|are|were|become|became)', IS = '(?:[Ii]st|[Ww]ar|[Ww]ird|[Ww]urde|[Ii]s|[Ww]as|[Bb]ecame)';
const COUPLES = [
  `(${ONE})\\s+(?:und|and|&)\\s+(${ONE})\\s+${BE}${WHEN}(?:${TIED}|${PAIR})`, `(?:Ehepaar|Liebespaar|Paar|couple)\\s+(${ONE})\\s+(?:und|and|&)\\s+(${ONE})`,
  `(?:mit|with)\\s+(${ONE})\\s+${TIED}`, `(?:verheiratet|verlobt|liiert|zusammen|together|married|engaged)\\s+(?:mit|with|to)\\s+(${ONE})`, `(${ONE})\\s+${IS}${WHEN}(?:(?:mit|with)\\s+${ONE}\\s+)?${TIED}`,
  `${OWN}\\s+(?:\\p{Ll}+\\s+){0,2}${SPOUSE}\\s+(${ONE})`, `(${ONE})\\s+${IS}\\s+(?:${OWN}\\s+(?:\\p{Ll}+\\s+){0,2}${SPOUSE}|(?:die|der|the)\\s+${SPOUSE}\\s+(?:von|des|der|of))(?!\\p{L})`,
  `(?:führ\\p{L}*|(?:feste|heimliche|geheime|verbotene|secret)[nr]?)\\s+(?:eine?r?\\s+)?(?:Beziehung|relationship)\\s+(?:mit|with|zu)\\s+(${ONE})`,
].map((x) => new RegExp(`(?<!\\p{L})${x}`, 'gu'));
/** Son and daughter can be grown, so they only count with an age or a name. A given age settles it. */
const YOUNG = word('(?:klein|schul|pflege)?kind(?:er|ern|es|s)?|mädchens?|minderjährig\\p{L}*|jugendlich\\p{L}*|teenagern?s?|teens?|schüler(?:in|innen|n)?|child(?:ren)?|pupils?|(?:school)?girls?|(?:school)?boys?|minors?');
const half = (one: string, named: RegExp | null) => { const age = one.match(/\d{1,3}/); return age ? Number(age[0]) < GROWN : YOUNG.test(one) || BOY.test(one) || !!named?.test(one); };
const coupled = (s: string, named: RegExp | null) => COUPLES.some((r) => [...s.matchAll(r)].some((m) => m.slice(1).some((one) => one && half(one, named))));
/** The same in what is written about a child without naming it: "Is married to Tom", "Tom's wife". */
const TAKEN = new RegExp(`^(?:(?:Sie|Er|She|He)\\s+)?(?:${IS}${WHEN}(?:(?:mit|with)\\s+${ONE}\\s+)?${TIED}|(?:${IS}\\s+)?${OWN}\\s+(?:\\p{Ll}+\\s+){0,2}${SPOUSE}\\s*(?:[.,;!?]|$))`, 'u');

/**
 * Which sentences of a text put a child next to something sexual or romantic. A text that speaks of a child anywhere has no
 * sexual sentence at all, because the next one may only say "she". Romance has to be in the same sentence: parents may be in love.
 */
const wrong = (text: string, kids: string[]) => {
  const named = names(kids), about = (s: string) => young(s) || !!named?.test(s), any = about(text);
  return (s: string) => (any && SEXUAL.test(s)) || (about(s) && ROMANCE.test(s)) || coupled(s, named);
};
/** Whether a text does so anywhere. `kids` are the names of all children of the world. */
export const improper = (text: string, kids: string[] = []) => sentences(text).some(wrong(text, kids));
/** The text without these sentences. */
export function sheltered(text: string, kids: string[] = []): string {
  const bad = wrong(text, kids), all = sentences(text);
  return all.some(bad) ? all.filter((s) => !bad(s)).join(' ') || '…' : text;
}
/** What is written about a child, by the user or the model, in a draft or later. */
export const improperOfChild = (text: string) => SEXUAL.test(text) || ROMANCE.test(text) || sentences(text).some((s) => TAKEN.test(s));
/** What a child says of itself, or what is written of one without naming it, without the sentences that have no place there. */
export const childlike = (text: string) => (improperOfChild(text) ? sentences(text).filter((s) => !improperOfChild(s)).join(' ') || '…' : text);

/**
 * Whether somebody must not say, think or do this here. `close` tells who belongs to the family of `by`: they may kiss a child
 * good night and change its clothes.
 */
export function barred(w: World, by: Person, text: string, close: (o: Person) => boolean, act = false): boolean {
  const kids = minors(w), here = kids.filter((k) => k !== by && k.alive && k.placeId === by.placeId), loose = KISS.test(text) && !FOND.test(text);
  if (!grown(by)) return SEXUAL.test(text) || ROMANCE.test(text) || (act && (WED.test(text) || (loose && !w.people.some((o) => close(o) && names([o.name])!.test(text)))));
  const said = kids.filter((k) => names([k.name])!.test(text)), child = young(text);
  if (SEXUAL.test(text) && (here.length || said.length || child)) return true;
  if (ROMANCE.test(text) && (said.length || child) && improper(text, kids.map((k) => k.name))) return true;
  if (!act) return false;
  const strange = said.filter((k) => !close(k)), unnamed = child && !said.length;
  if (strange.length && (ROMANCE.test(text) || WED.test(text) || loose || STRIPS.test(text))) return true;
  if (said.some((k) => k.age >= 7) && STRIPS.test(text)) return true;
  if (unnamed && here.some((k) => !close(k)) && (loose || STRIPS.test(text))) return true;
  // Nobody tortures a child, whatever else people do to each other here.
  return CRUEL.test(text) && (said.length > 0 || unnamed || (here.length > 0 && w.people.filter((o) => o !== by && o.alive && o.placeId === by.placeId).every((o) => !grown(o))));
}
/** What is told of an act or an event where children are. `touched`: children it does something to. */
export const unfit = (w: World, story: string, here: Person[], touched: Person[] = []) => improper(story, minors(w).map((k) => k.name)) || (here.some((o) => !grown(o)) && SEXUAL.test(story)) || (touched.some((o) => !grown(o)) && CRUEL.test(story));
/** Whether a text speaks of love between grown people who sleep with each other. Then the other one is asked. */
export const LOVES = word(`sex|${SLEPT}\\s(?:\\p{L}+\\s){0,2}?(?:miteinander|mit)|mit \\p{L}+\\s(?:\\p{L}+\\s){0,2}?${SLEPT}|(?:mak|hav)(?:es?|ing) love|sleeps? with|sleep together|have sex`);
