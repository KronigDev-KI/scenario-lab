/** Where places lie and what stands in them, worked out from how they are connected and described. */
import type { Place, World } from './world.ts';

export const SETTINGS = ['sea', 'snow', 'meadow', 'forest', 'desert', 'city', 'cellar', 'rock', 'space'] as const;
export type Setting = (typeof SETTINGS)[number];

/* ---------- what a description mentions ---------- */

const NAMED: [prop: string, words: RegExp, plural?: number][] = [
  ['door', /(?:stahl|eisen|metall|panzer|holz)?tür(?:en)?|(?:steel |iron |metal |wooden )?doors?/u], ['window', /fenster|windows?/u], ['bed', /betten|bett|pritschen?|matratzen?|beds?|bunks?|cots?|mattress(?:es)?/u],
  ['table', /\p{L}*tisch(?:en?)?|tables?|desks?/u], ['chair', /\p{L}*stuhl|\p{L}*stühlen?|hocker|chairs?|stools?|sitze/u], ['bench', /sitzb[aä]nke?|holzb[aä]nke?|bänken?|benches|bench/u], ['shelf', /\p{L}*regal(?:en?)?|shelf|shelves/u],
  ['wardrobe', /\p{L}*schrank|\p{L}*schränken?|spind(?:en?)?|wardrobes?|lockers?|cupboards?/u], ['crate', /\p{L}*kisten?|crates?/u], ['barrel', /\p{L}*fass|\p{L}*fässern?|barrels?/u], ['lamp', /\p{L}*lampen?|laternen?|lamps?|lanterns?|lights?/u],
  ['fireplace', /kamin|fireplace|hearth/u], ['stove', /herd|\p{L}*ofen|stove|oven/u], ['sink', /waschbecken|spüle|sink/u], ['toilet', /toiletten?|toilets?/u], ['bathtub', /\p{L}*wannen?|(?:bath)?tubs?/u], ['sofa', /sofas?|couch(?:es)?/u], ['campfire', /lagerfeuer|feuerstelle|campfire|fire pit/u],
  ['palm', /palmen?|palm trees?/u, 3], ['tree', /\p{L}*bäumen?|\p{L}*baum|\p{L}*wald|dschungel|trees?|forest|jungle|woods/u, 4], ['bush', /büschen?|busch|sträuchern?|strauch|bush(?:es)?|shrubs?/u, 3], ['reeds', /schilf|hohe[ms]? gras|reeds|tall grass/u, 3],
  ['cave', /höhlen?|caves?/u], ['rock', /\p{L}*felsen|\p{L}*fels|felswand|steinen?|rocks?|boulders?|cliff/u, 3], ['wreck', /wracks?|\p{L}*rumpfs?|wreck(?:age)?|fuselage/u], ['debris', /trümmer\p{L}*|schutt|debris|rubble/u],
  ['well', /brunnen|(?:the|a|old|stone) well/u], ['fence', /\p{L}*zaun|\p{L}*zäunen?|fences?/u], ['boat', /\p{L}*boot(?:en?)?|kahn|boats?/u], ['pier', /bootssteg|steg|pier|jetty/u], ['tent', /zelt(?:en?)?|tents?/u], ['machine', /maschinen?|generator(?:en)?|machines?|generators?/u],
  ['computer', /computer|bildschirm(?:en?)?|monitor(?:en?)?|\p{L}*rechner|screens?|monitors?/u], ['altar', /altar/u], ['bar', /theke|tresen|bar|counter/u], ['car', /autos?|lastwagen|cars?|trucks?/u], ['plant', /topfpflanzen?|zimmerpflanzen?|potted plants?/u],
  ['rug', /teppich(?:en?)?|rugs?|carpets?/u], ['pool', /pool|schwimmbecken/u], ['statue', /statuen?|statues?/u], ['grave', /\p{L}*gräbern?|grabsteinen?|graves?|gravestones?/u, 4], ['stairs', /treppen?|stairs|staircase/u],
];
const COUNT: Record<string, number> = { ein: 1, eine: 1, einen: 1, einem: 1, einer: 1, a: 1, an: 1, one: 1, the: 0, zwei: 2, two: 2, drei: 3, three: 3, vier: 4, four: 4, fünf: 5, five: 5, sechs: 6, six: 6, sieben: 7, seven: 7, acht: 8, eight: 8, neun: 8, nine: 8, zehn: 8, ten: 8 };
const NONE = /^(?:kein\p{L}*|ohne|no|without|weder|nor)$/u;
const MATCH = NAMED.map(([prop, words, plural]) => ({ prop, plural: plural ?? 2, find: new RegExp(`(?<!\\p{L})(?:${words.source})(?!\\p{L})`, 'gu') }));
const LIMIT = 14;
/** What only stands under a roof. */
export const HOUSEHOLD = new Set(['bed', 'wardrobe', 'sink', 'toilet', 'bathtub', 'sofa', 'stove', 'door', 'rug', 'computer', 'shelf', 'window', 'fireplace', 'stairs']);
const OUTSIDE = new Set(['tree', 'palm', 'rock', 'cave', 'reeds', 'boat', 'pier']);

const MOST: Record<string, number> = { well: 1, altar: 1, toilet: 1, stove: 1, bar: 1, campfire: 1, fireplace: 1, chair: 6, bed: 8, tree: 5, palm: 4, bush: 4, rock: 4, reeds: 4, grave: 5, crate: 4, barrel: 4, bench: 4, tent: 4, computer: 4, shelf: 3, window: 3, table: 3, machine: 3, fence: 4 };
/** Rooms whose name says what they are for: what may stand there, and what has to. */
const ROOMS: [name: RegExp, may: string, must: string][] = [
  [/küche|kombüse|kitchen|galley/, 'stove sink shelf table chair lamp window plant crate barrel bar wardrobe bench rug fireplace', 'stove sink shelf'],
  [/(?<!schwimm)bad(?!\p{L}*strand)|dusch|toilette|wc|bath|shower|restroom|washroom/u, 'sink toilet bathtub shelf lamp window plant wardrobe bench', 'sink toilet'],
  [/flur|gang$|korridor|diele|foyer|eingang|hall(?:way)?$|corridor|entrance|lobby/, 'shelf wardrobe lamp rug plant chair bench window stairs statue crate', 'lamp'],
  [/schlaf|koje|quartier|kabine|bedroom|dorm|bunk|sleeping|cabin|quarters/, 'bed wardrobe lamp rug chair shelf plant window table crate', 'bed lamp'],
  [/wohn|salon|lounge|living|kaminzimmer|stube|aufenthalt/, 'sofa table chair shelf lamp rug plant window fireplace bar computer bench wardrobe', 'sofa table lamp'],
  [/lager|keller|vorrat|abstell|stor(?:e|age)|cellar|pantry|supply/, 'shelf crate barrel lamp machine table wardrobe', 'shelf crate barrel'],
  [/büro|besprech|konferenz|office|meeting|conference/, 'computer table chair shelf lamp plant wardrobe window rug sofa', 'table chair chair lamp'],
  [/kirche|kapelle|church|chapel/, 'altar bench statue lamp window rug', 'altar bench bench'],
  [/speise|esszimmer|kantine|mensa|dining|canteen|mess/, 'table chair lamp window plant shelf bar rug bench fireplace', 'table chair chair chair'],
  [/bar$|kneipe|gasthaus|wirtshaus|wirtschaft|pub$|inn$|tavern/, 'bar table chair lamp fireplace barrel window shelf rug bench plant', 'bar table chair chair'],
  [/maschinen|technik|reaktor|werkstatt|labor|brücke|zentrale|kommando|kontroll|engine|workshop|lab|bridge|control|command/, 'machine computer table chair shelf crate barrel lamp', 'machine lamp'],
  [/kranken|lazarett|medi|arzt|infirmary|sick|clinic/, 'bed shelf sink table chair lamp wardrobe', 'bed shelf sink'],
];
/** Never inside a house, unless the description says so. */
const OUTDOORSY = new Set(['campfire', 'tree', 'bush', 'rock', 'well', 'fence', 'boat', 'tent', 'car', 'palm', 'reeds', 'cave', 'wreck', 'debris', 'grave', 'pier', 'pool', 'altar', 'stairs']);
/** The model likes to put a car into the kitchen and seven sofas into the hall. What a room is for decides what may stand there. */
export function sensible(props: string[], name = '', indoor = true): string[] {
  const room = indoor ? ROOMS.find(([find]) => find.test(name.toLowerCase())) : undefined, may = room && new Set(room[1].split(' '));
  const kept = props.filter((p) => (may ? may.has(p) || p === 'door' : !indoor || !OUTDOORSY.has(p)));
  for (const p of room?.[2].split(' ') ?? []) if (kept.filter((x) => x === p).length < room![2].split(' ').filter((x) => x === p).length) kept.push(p);
  return kept.filter((p, i) => kept.slice(0, i).filter((x) => x === p).length < (MOST[p] ?? 2));
}

/** "A wardrobe with doors" is no second way out. */
const OF_FURNITURE = /(?:schr[aä]nk|regal|kommode|vitrine|ofen|truhe|cupboard|cabinet|wardrobe|shel(?:f|ves)|chest|oven|stove)\p{L}* (?:mit|with)(?: \p{L}+)?$/u;
/** The props of a place, plus everything its description names that is still missing. */
export function furnish(props: string[], description: string, indoor: boolean): string[] {
  const text = description.toLowerCase(), out = [...props];
  for (const { prop, plural, find } of MATCH) {
    if ((indoor ? OUTSIDE : HOUSEHOLD).has(prop)) continue;
    let want = 0;
    for (const m of text.matchAll(find)) {
      const before = text.slice(0, m.index).split(/[.;:!?]/).at(-1)!.split(/[\s,]+/).filter(Boolean).slice(-3);
      if (before.some((b) => NONE.test(b)) || (prop === 'door' && OF_FURNITURE.test(before.join(' ')))) continue;
      const counted = before.map((b) => COUNT[b]).filter((n) => n).at(-1), many = /(?:en|er|ern|e|s|wald|dschungel|forest|jungle)$/.test(m[0]) && !/^(?:fenster|hocker|computer|\p{L}*rechner|stairs)$/u.test(m[0]);
      want = Math.max(want, counted ?? (many ? plural : 1));
    }
    for (let have = out.filter((p) => p === prop).length; have < want && out.length < LIMIT; have++) out.push(prop);
  }
  return out;
}

/** A cellar is dug into soil. Caves and mines are rock. */
export const buried = (text: string) => /keller|bunker|unterirdisch|cellar|basement|underground/.test(text.toLowerCase()) && !/höhle|bergwerk|stollen|\bcave|\bmine\b/.test(text.toLowerCase());

/** What lies around the places. The model names it for new worlds; older ones give it away by their words and grounds. */
export function settingOf(w: Pick<World, 'premise' | 'setting'> & { places: Pick<Place, 'name' | 'description' | 'ground' | 'indoor'>[] }): Setting {
  if (w.setting) return w.setting;
  const text = `${w.premise} ${w.places.map((p) => `${p.name} ${p.description}`).join(' ')}`.toLowerCase(), has = (g: string) => w.places.some((p) => p.ground === g);
  if (/raumstation|weltraum|raumschiff|space ?station|spaceship|orbit/.test(text)) return 'space';
  if (/insel|strand|meer|küste|island|beach|\bsea\b|ocean|coast|\bschiff|\bship\b/.test(text) || (has('sand') && has('water'))) return 'sea';
  if (has('snow') || /schnee|winter|snow/.test(text)) return 'snow';
  if (/wüste|desert/.test(text) || has('sand')) return 'desert';
  if (w.places.every((p) => p.indoor)) return buried(text) ? 'cellar' : /büro|firma|stadt|office|company|city/.test(text) ? 'city' : 'rock';
  return /wald|dschungel|forest|jungle/.test(text) ? 'forest' : 'meadow';
}

/* ---------- where places lie ---------- */

type Box = Pick<Place, 'x' | 'y' | 'w' | 'h'>;
type Spot = Box & Pick<Place, 'id' | 'indoor' | 'ground' | 'exits'> & { name?: string };
const SIZE: Record<number, [number, number]> = { 1: [5, 4], 2: [7, 5], 3: [9, 7] };
/** Its name says it only leads somewhere. An entrance or an exit does not. */
const CORRIDOR = /(?<!ein|aus|zu)gang$|flur$|korridor|tunnel|hallway$|corridor|passage(?:way)?$/, NOOK = /abstell|kammer$|\bwc$|toilette$|closet|pantry|toilet$/;
/** Width and depth of a place. A corridor is narrow and as long as the rooms along it need. */
function footprint(p: Spot, size: number, all: Spot[]): [number, number] {
  const name = (p.name ?? '').toLowerCase();
  if (p.indoor && CORRIDOR.test(name)) return [Math.max([7, 9, 12][size - 1] ?? 7, Math.min(16, all.filter((o) => o !== p && linked(o, p)).length * 2.5)), 2];
  return p.indoor && size === 1 && NOOK.test(name) ? [4, 3] : SIZE[size] ?? SIZE[1]!;
}
const linked = (a: Spot, b: Spot) => a.exits.includes(b.id) || b.exits.includes(a.id);
const between = (a: Box, b: Box) => [Math.max(a.x - b.x - b.w, b.x - a.x - a.w), Math.max(a.y - b.y - b.h, b.y - a.y - a.h)] as const;

/** Places that are a building of their own. A church is not a room of the bakery, even if a path joins them. */
const HOUSE = /kirche|kapelle|gasthaus|wirtshaus|gasthof|kneipe|bäckerei|metzgerei|schule(?!r)|tankstelle|hütte|haus$|häuschen|scheune|stall$|schmiede|mühle|laden$|geschäft|apotheke|praxis|rathaus|post$|polizei|feuerwache|^alm$|bauernhof|turm$|church|chapel|\binn$|tavern|\bpub$|bakery|school|gas station|cabin$|\bhut$|house$|barn|stable$|smithy|forge$|\bmill$|\bshop$|\bstore$|pharmacy|town hall|post office|police|farm|tower$/;
export const building = (name: string) => HOUSE.test(name.toLowerCase());
const own = (p: Spot) => building(p.name ?? '');
/** Rooms of one house share a wall, everything else keeps a strip of land in between. */
function gapOf(a: Spot, b: Spot, all: Spot[]) {
  if (a.indoor && b.indoor) return own(a) && own(b) ? 2 : linked(a, b) || all.some((c) => c.indoor && linked(a, c) && linked(b, c)) ? 0 : 2;
  return a.indoor || b.indoor ? 1 : 1.5;
}

/** The sides of a place, in the order they are tried. */
export const SIDES = ['east', 'west', 'south', 'north'] as const;
export type Side = (typeof SIDES)[number];
/** Find the best free position next to the places this one is connected to, on the side somebody wishes for if there is room. Tells whether the wish came true. */
export function settle(p: Spot, placed: Spot[], wish?: Side): boolean {
  if (!placed.length) { p.x = 0; p.y = 0; return true; }
  const near = placed.filter((o) => linked(p, o)), hosts = near.length ? near : placed, all = [...placed, p];
  const cx = placed.reduce((a, o) => a + o.x + o.w / 2, 0) / placed.length, cy = placed.reduce((a, o) => a + o.y + o.h / 2, 0) / placed.length;
  let best = Infinity, spot = [0, 0, p.w, p.h], there = false;
  // A corridor may run either way, everything else stays as it is.
  const long = Math.max(p.w, p.h) >= 3 * Math.min(p.w, p.h), ways = long ? [[p.w, p.h], [p.h, p.w]] : [[p.w, p.h]];
  for (const sides of wish ? [[SIDES.indexOf(wish)], [0, 1, 2, 3]] : [[0, 1, 2, 3]]) if (best === Infinity) for (const [w, h] of ways as [number, number][]) for (const o of hosts) for (const side of sides) {
    const g = gapOf(p, o, all), flat = side < 2, room = flat ? [2 - h, o.h - 2] : [2 - w, o.w - 2];
    for (let s = room[0]!; s <= room[1]!; s += 0.5) {
      const x = flat ? (side ? o.x - w - g : o.x + o.w + g) : o.x + s, y = flat ? o.y + s : side === 2 ? o.y + o.h + g : o.y - h - g, box = { ...p, x, y, w, h };
      if (placed.some((q) => { const [dx, dy] = between(box, q); return Math.max(dx, dy) < gapOf(p, q, all) - 1e-6; })) continue;
      const far = near.reduce((a, q) => { const [dx, dy] = between(box, q); return a + Math.max(0, dx) + Math.max(0, dy); }, 0);
      const x0 = Math.min(x, ...placed.map((q) => q.x)), x1 = Math.max(x + w, ...placed.map((q) => q.x + q.w)), y0 = Math.min(y, ...placed.map((q) => q.y)), y1 = Math.max(y + h, ...placed.map((q) => q.y + q.h));
      const out = Math.hypot(x + w / 2 - cx, y + h / 2 - cy);
      // Water belongs to the edge, houses to the back where they hide nothing, and edges line up.
      const score = far * 3 + (x1 - x0 + y1 - y0) * 0.5 + Math.abs(x1 - x0 - (y1 - y0) * 1.3) * 0.25 + out * (p.ground === 'water' ? -0.35 : 0.25) + (p.indoor && !o.indoor ? (x + y) * 0.06 : 0) + (s === 0 ? -0.3 : 0);
      if (score < best - 1e-9) { best = score; spot = [x, y, w, h]; there = !wish || SIDES[side] === wish; }
    }
  }
  if (best === Infinity) spot = [Math.max(...placed.map((q) => q.x + q.w)) + 2, 0, p.w, p.h];
  [p.x, p.y, p.w, p.h] = spot as [number, number, number, number];
  return there;
}

/** The size of a place that is added later. */
export const fit = (p: Spot, all: Spot[], size = 1) => { [p.w, p.h] = footprint(p, size, all); };

/** Lay out a whole world, following the ways from the first place on. */
export function layout(places: Spot[], sizes?: number[]) {
  if (sizes) places.forEach((p, i) => { [p.w, p.h] = footprint(p, sizes[i] ?? 1, places); });
  const left = [...places], done: Spot[] = [];
  while (left.length) {
    const reach = (p: Spot) => (done.length && !done.some((o) => linked(o, p)) ? 100 : 0) + (p.ground === 'water' ? 10 : 0);
    const next = left.reduce((a, b) => (reach(b) < reach(a) ? b : a));
    left.splice(left.indexOf(next), 1); settle(next, done); done.push(next);
  }
}

/** The points where the way between two places leaves the one and enters the other. In a shared wall both are the same door. */
export function gates(a: Box, b: Box): [[number, number], [number, number]] {
  const axis = (a0: number, a1: number, b0: number, b1: number): [number, number] => {
    if (a1 <= b0) return [a1, b0]; if (b1 <= a0) return [a0, b1];
    const lo = Math.max(a0, b0), hi = Math.min(a1, b1); return [(lo + hi) / 2, (lo + hi) / 2];
  };
  const [ax, bx] = axis(a.x, a.x + a.w, b.x, b.x + b.w), [ay, by] = axis(a.y, a.y + a.h, b.y, b.y + b.h);
  return [[ax, ay], [bx, by]];
}
export const touching = (a: Box, b: Box) => { const [dx, dy] = between(a, b); return Math.max(dx, dy) < 0.01 && Math.min(dx, dy) < -0.9; };
