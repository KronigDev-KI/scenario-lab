/** What a person can do right now, and what happens when they do it. The model only picks; the rules decide. */
import { type Texts, texts } from './i18n/index.ts';
import { speech, text, type Schema } from './llm.ts';
import { type Item, MOVES, type MoveId, type Person, type World, type WorldEvent, clamp, hurt, itemsOf, place, present, random, relate, remember, transfer, useUp, visibleItems } from './world.ts';

export type Move = {
  thought: string; action: string; words?: string; to?: string; quiet?: boolean; place?: string; item?: string; amount?: number; who?: string; with?: string; what?: string; minutes?: number;
  feelings?: { who: string; change: number; reason: string }[]; plan?: string; mood?: string;
};

const label = (i: Item) => i.name;
const one = (values: string[]) => ({ enum: [...new Set(values)] });
const whole = (lo: number, hi: number) => ({ type: 'integer', minimum: lo, maximum: hi });
export const minStay = (w: World) => ({ detailed: 5, normal: 20, fast: 60 })[w.rules.pace];
/** Minutes until somebody who was spoken to answers. This decides how fast the clock moves while people talk. */
const beat = (w: World) => ({ detailed: 1, normal: 2, fast: 20 })[w.rules.pace];
const count = (n: number, name: string) => (n > 1 ? `${n}× ${name}` : name);

export const others = (w: World, p: Person) => present(w, p.placeId).filter((o) => o.id !== p.id);
export const canTalk = (w: World, p: Person) => others(w, p).length > 0 && (place(w, p.placeId)?.quietUntil ?? 0) <= w.t;

/**
 * Every move starts with its number: with bare verbs the model writes the one it has in mind, and where that is not
 * allowed the grammar bends it letter by letter into another (German "gehen" became "gewalt").
 */
const code = (t: Texts, id: MoveId) => `${String(MOVES.indexOf(id) + 1).padStart(2, '0')} ${t.moves[id][0]}`;
/** "04 give" in any language, or the bare id. */
export const moveId = (action: string): MoveId | undefined => (/^\d/.test(action) ? MOVES[Number.parseInt(action, 10) - 1] : MOVES.find((m) => m === action));
export const allMoves = (t: Texts) => MOVES.map((id) => `${code(t, id)}: ${t.moves[id][1]}`).join('\n');
export const menu = (s: Schema) => (s.anyOf as { properties: { action: { const: string } } }[]).map((o) => o.properties.action.const).join(', ');

export function legalMoves(w: World, p: Person, mute = false): Schema {
  const t = texts(w.language), here = place(w, p.placeId);
  const near = others(w, p), awake = near.filter((o) => !o.sleeping);
  const seen = visibleItems(w, p), own = itemsOf(w, p.id);
  const lo = minStay(w);
  const talk = !mute && canTalk(w, p);
  // Left to itself the model never mentions a feeling. After something happened with somebody here, it has to.
  const lately = p.memories.slice(-8), moved = near.filter((o) => lately.some((m) => m.text.includes(o.name)));
  const options: [MoveId, Record<string, unknown>][] = [];
  if (talk && awake.length) options.push(['say', { to: one([...awake.map((o) => o.name), t.everyone]), quiet: { type: 'boolean' } }]);
  if (here?.exits.length) options.push(['go', { place: one(here.exits.map((e) => place(w, e)?.name ?? '').filter(Boolean)) }]);
  if (seen.length) options.push(['take', { item: one(seen.map(label)), amount: whole(1, 20) }]);
  if (own.length) {
    if (near.length) options.push(['give', { item: one(own.map(label)), amount: whole(1, 20), to: one(near.map((o) => o.name)) }]);
    options.push(['drop', { item: one(own.map(label)), amount: whole(1, 20) }], ['hide', { item: one(own.map(label)), amount: whole(1, 20) }]);
  }
  const food = [...own, ...seen].filter((i) => i.kind === 'food'), drink = [...own, ...seen].filter((i) => i.kind === 'drink');
  if (food.length && p.needs.hunger > 12) options.push(['eat', { item: one(food.map(label)) }]);
  if (drink.length && p.needs.thirst > 8) options.push(['drink', { item: one(drink.map(label)) }]);
  if (p.needs.fatigue > 35) options.push(['sleep', { minutes: whole(30, p.needs.fatigue > 65 ? 540 : 150) }]);
  options.push(['search', { minutes: whole(lo, 90) }]);
  if (near.length) {
    options.push(['attack', { who: one(near.map((o) => o.name)), with: one([t.hands, ...own.filter((i) => i.kind === 'weapon' || i.kind === 'tool').map(label)]) }]);
    const sleepers = near.filter((o) => o.sleeping);
    if (sleepers.length) options.push(['wake', { who: one(sleepers.map((o) => o.name)) }]);
  }
  const medicine = own.filter((i) => i.kind === 'medicine');
  if (medicine.length) options.push(['treat', { who: one([p.name, ...near.map((o) => o.name)]), item: one(medicine.map(label)) }]);
  options.push(['act', { what: text(260, 8), minutes: whole(lo, 240) }], ['wait', { minutes: whole(lo, 180) }]);

  // The body has the last word: nobody dies of thirst with a bottle in their hand, and nobody stays awake for ever.
  const has = (id: MoveId) => options.some((o) => o[0] === id);
  const must: MoveId | null = w.rules.needs && p.needs.thirst >= 85 && has('drink') ? 'drink' : w.rules.needs && p.needs.hunger >= 85 && has('eat') ? 'eat' : p.needs.fatigue >= 95 ? 'sleep' : null;

  return { anyOf: options.filter((o) => !must || o[0] === must).map(([id, params]) => {
    const properties: Record<string, unknown> = { thought: text(420, 10), action: { const: code(t, id) }, ...params };
    if (near.length && !mute) properties.words = speech(t.quotes, 400, id !== 'say');
    if (near.length) properties.feelings = { type: 'array', minItems: moved.length ? 1 : 0, maxItems: 2, items: { type: 'object', additionalProperties: false, required: ['who', 'change', 'reason'], properties: { who: one((moved.length ? moved : near).map((o) => o.name)), change: whole(-30, 30), reason: text(160, 3) } } };
    properties.mood = text(40, 3);
    properties.plan = text(220, 0);
    return { type: 'object', additionalProperties: false, required: Object.keys(properties), properties };
  }) };
}

const byName = (w: World, p: Person, name?: string) => others(w, p).find((o) => o.name === name);

/** Tell everybody awake in the room, except the actor. */
export function witness(w: World, p: Person, textForOthers: string, weight = 1, skip: string[] = []) {
  for (const o of others(w, p)) if (!o.sleeping && !skip.includes(o.id)) remember(o, w.t, textForOthers, weight);
}

export type Outcome = { events: WorldEvent[]; minutes: number; free?: string };

export function perform(w: World, p: Person, m: Move): Outcome {
  const { event: e, memory: mem, doing, with: using, cause } = texts(w.language);
  const id = moveId(m.action), events: WorldEvent[] = [];
  const log = (kind: WorldEvent['kind'], t: string, weight = 0, targetId: string | null = null, extra: Partial<WorldEvent> = {}) =>
    events.push({ t: w.t, kind, placeId: p.placeId, actorId: p.id, targetId, text: t, weight, ...extra });
  const lo = minStay(w), brief = Math.ceil(lo / 2); // Small things take a moment, but nobody decides anew every minute.
  const here = place(w, p.placeId), hereName = here?.name ?? '';
  p.sleeping = false;
  if (m.mood) p.mood = m.mood;
  if (m.plan) p.plan = m.plan;
  if (m.thought) { log('thought', m.thought); remember(p, w.t, mem.thought(m.thought), 0.4); }

  // Stage directions in brackets and stray quotation marks are not speech.
  const words = m.words?.replace(/\([^)]*\)|\*[^*]*\*/g, '').replace(/^[\s„“”"»«]+|[\s„“”"»«]+$/g, '').trim();
  if (words && others(w, p).length && (id === 'say' || words.length > 1)) {
    const to = byName(w, p, id === 'say' || id === 'give' ? m.to : m.who);
    const quiet = id === 'say' && !!m.quiet && !!to;
    log('speech', words, 0, to?.id ?? null, quiet ? { quiet: true } : {});
    remember(p, w.t, mem.said(to?.name ?? null, words), 0.8);
    for (const o of others(w, p)) {
      if (o.sleeping) continue;
      if (quiet && o !== to) { remember(o, w.t, mem.whisperSeen(p.name, to.name), 1); continue; }
      remember(o, w.t, quiet ? mem.whisperHeard(p.name, words) : !to ? mem.saidAloud(p.name, words) : o === to ? mem.saidToYou(p.name, words) : mem.saidTo(p.name, to.name, words), o === to ? 1.4 : 0.9);
      if (o === to) o.nextAt = Math.min(o.nextAt, w.t + beat(w));
    }
    if (!to) { // Said to the room: whoever cares most answers.
      const ready = others(w, p).filter((o) => !o.sleeping).sort((a, b) => Math.abs(b.relations[p.id]?.value ?? 0) + b.needs.stress - Math.abs(a.relations[p.id]?.value ?? 0) - a.needs.stress);
      for (const [i, o] of ready.slice(0, 2).entries()) o.nextAt = Math.min(o.nextAt, w.t + beat(w) + i);
    }
    if (here) {
      here.talk++;
      const cap = { detailed: 36, normal: 14, fast: 6 }[w.rules.pace];
      if (here.talk >= cap) { here.talk = 0; here.quietUntil = w.t + { detailed: 15, normal: 60, fast: 150 }[w.rules.pace]; }
    }
  }

  for (const f of m.feelings ?? []) {
    const o = byName(w, p, f.who);
    if (o && f.change) { const r = relate(w, p, o, f.change, f.reason); if (r) events.push(r); }
  }

  const find = (list: Item[]) => list.find((i) => i.name === m.item);
  const missing = () => { remember(p, w.t, mem.gone(m.item ?? ''), 1.5); log('action', e.gone(p.name, m.item ?? '')); return { events, minutes: 1 }; };

  switch (id) {
    case 'say': return { events, minutes: brief };
    case 'go': {
      const to = w.places.find((x) => x.name === m.place && here?.exits.includes(x.id));
      if (!to) return { events, minutes: 1 };
      witness(w, p, mem.left(p.name, to.name), 0.5);
      log('move', e.goes(p.name, hereName, to.name));
      p.placeId = to.id; p.doing = doing.arriving(to.name);
      witness(w, p, mem.cameIn(p.name, to.name), 0.5);
      const curious = others(w, p).filter((o) => !o.sleeping)[0];
      if (curious && to.quietUntil <= w.t) curious.nextAt = Math.min(curious.nextAt, w.t + 2 * beat(w));
      return { events, minutes: brief };
    }
    case 'take': {
      const i = find(visibleItems(w, p)); if (!i) return missing();
      const n = transfer(w, i, m.amount ?? 1, { ownerId: p.id }), what = count(n, i.name);
      log('item', e.takes(p.name, what), i.kind === 'weapon' ? 1 : 0);
      remember(p, w.t, mem.youTook(what), 1);
      witness(w, p, mem.took(p.name, what), n > 2 || i.kind === 'weapon' ? 2 : 1);
      p.doing = doing.took(i.name); return { events, minutes: brief };
    }
    case 'give': {
      const i = find(itemsOf(w, p.id)), o = byName(w, p, m.to); if (!i || !o) return missing();
      const what = count(transfer(w, i, m.amount ?? 1, { ownerId: o.id }), i.name);
      log('item', e.gives(p.name, o.name, what), 1, o.id);
      remember(o, w.t, mem.gaveYou(p.name, what), 2); remember(p, w.t, mem.youGave(o.name, what), 1.2);
      witness(w, p, mem.gave(p.name, o.name, what), 1, [o.id]);
      if (!o.sleeping) o.nextAt = Math.min(o.nextAt, w.t + beat(w));
      p.doing = doing.giving(o.name); return { events, minutes: brief };
    }
    case 'drop': case 'hide': {
      const i = find(itemsOf(w, p.id)); if (!i) return missing();
      const hide = id === 'hide', watchers = others(w, p).filter((o) => !o.sleeping);
      const what = count(transfer(w, i, m.amount ?? 1, { placeId: p.placeId, ...(hide && { hiddenBy: p.id }) }), i.name);
      log('item', hide ? e.hides(p.name, what, hereName) : e.drops(p.name, what), hide ? 1 : 0);
      remember(p, w.t, hide ? mem.youHid(what, hereName) : mem.youDropped(what, hereName), hide ? 3 : 1);
      if (!hide) witness(w, p, mem.dropped(p.name, what), 0.8);
      else for (const o of watchers) if (random(w) < 0.4) remember(o, w.t, mem.sawHiding(p.name, i.name, hereName), 3);
      p.doing = hide ? doing.hiding : doing.dropping; return { events, minutes: brief };
    }
    case 'eat': case 'drink': {
      const eat = id === 'eat', i = find([...itemsOf(w, p.id), ...visibleItems(w, p)].filter((x) => x.kind === (eat ? 'food' : 'drink'))); if (!i) return missing();
      if (eat) p.needs.hunger = clamp(p.needs.hunger - 45, 0, 100); else p.needs.thirst = clamp(p.needs.thirst - 55, 0, 100);
      useUp(w, i);
      log('item', (eat ? e.eats : e.drinks)(p.name, i.name));
      witness(w, p, (eat ? mem.ate : mem.drank)(p.name, i.name), 0.9); remember(p, w.t, (eat ? mem.youAte : mem.youDrank)(i.name), 0.6);
      p.doing = eat ? doing.eating : doing.drinking; return { events, minutes: eat ? Math.max(lo, 10) : brief };
    }
    case 'sleep': {
      p.sleeping = true; p.doing = doing.sleeping; log('sleep', e.sleeps(p.name, hereName));
      witness(w, p, mem.wentToSleep(p.name), 0.6);
      return { events, minutes: clamp(m.minutes ?? 60, 30, 540) };
    }
    case 'wake': {
      const o = byName(w, p, m.who); if (!o) return { events, minutes: 1 };
      o.sleeping = false; o.nextAt = w.t + 1; o.doing = doing.justWoke; remember(o, w.t, mem.wokeYou(p.name), 1.5);
      log('action', e.wakes(p.name, o.name), 0, o.id); return { events, minutes: brief };
    }
    case 'search': {
      const min = clamp(m.minutes ?? lo, lo, 90);
      const found = w.items.filter((i) => i.placeId === p.placeId && i.hiddenBy && i.hiddenBy !== p.id && i.qty > 0).filter(() => random(w) < 0.25 + min / 120);
      for (const i of found) i.hiddenBy = null;
      const list = found.map((i) => count(i.qty, i.name)).join(', ');
      log('action', found.length ? e.finds(p.name, hereName, list) : e.findsNothing(p.name, hereName), found.length ? 2 : 0);
      remember(p, w.t, found.length ? mem.youFound(hereName, list) : mem.youFoundNothing(hereName), found.length ? 3.5 : 1);
      witness(w, p, found.length ? mem.found(p.name, hereName, list) : mem.searches(p.name, hereName), found.length ? 3 : 0.7);
      p.doing = doing.searching(hereName); return { events, minutes: min };
    }
    case 'attack': {
      const o = byName(w, p, m.who); if (!o) return { events, minutes: 1 };
      const tool = itemsOf(w, p.id).find((i) => i.name === m.with);
      const strength = (x: Person) => 0.4 + x.health / 160 - x.needs.fatigue / 400;
      const hit = o.sleeping || random(w) < clamp(0.45 + strength(p) * 0.5 - strength(o) * 0.3, 0.15, 0.95);
      const damage = Math.round((tool?.kind === 'weapon' ? 28 : tool ? 18 : 8) * (0.5 + random(w)) * (o.sleeping ? 1.6 : 1));
      const how = using(tool?.name ?? null);
      o.sleeping = false; o.needs.stress = 100; p.needs.stress = clamp(p.needs.stress + 25, 0, 100);
      log('fight', hit ? e.hits(p.name, o.name, how, damage) : e.misses(p.name, o.name, how), 3, o.id);
      remember(o, w.t, mem.attackedYou(p.name, how, hit), 5);
      remember(p, w.t, mem.youAttacked(o.name, how, hit), 4);
      witness(w, p, mem.attacked(p.name, o.name, how), 4, [o.id]);
      const r = relate(w, o, p, -35, mem.attackNote(how)); if (r) events.push(r);
      if (hit) events.push(...hurt(w, o, damage, cause.killedBy(p.name, how)));
      if (o.alive) o.nextAt = Math.min(o.nextAt, w.t + 1);
      // The two who care most step in first, the rest looks on for a moment.
      const care = (x: Person) => Math.abs(x.relations[o.id]?.value ?? 0) + Math.abs(x.relations[p.id]?.value ?? 0);
      others(w, p).filter((x) => x !== o && !x.sleeping).sort((a, b) => care(b) - care(a)).forEach((x, i) => { x.nextAt = Math.min(x.nextAt, w.t + (i < 2 ? 2 : brief)); });
      if (here) here.quietUntil = 0;
      p.doing = doing.fighting(o.name); return { events, minutes: brief };
    }
    case 'treat': {
      const i = find(itemsOf(w, p.id)), o = m.who === p.name ? p : byName(w, p, m.who); if (!i || !o) return missing();
      useUp(w, i); o.health = clamp(o.health + 25, 0, 100);
      log('action', o === p ? e.treatsSelf(p.name, i.name) : e.treats(p.name, o.name, i.name), 1, o.id);
      if (o !== p) { remember(o, w.t, mem.treatedYou(p.name, i.name), 3); const r = relate(w, o, p, 15, mem.treatNote); if (r) events.push(r); }
      witness(w, p, mem.treated(p.name, o === p ? null : o.name, i.name), 1, [o.id]);
      p.doing = doing.treating; return { events, minutes: Math.max(lo, 10) };
    }
    case 'act': p.doing = m.what ?? ''; return { events, minutes: clamp(m.minutes ?? lo, lo, 240), free: m.what };
    default: p.doing = doing.watching; return { events, minutes: clamp(m.minutes ?? lo, lo, 180) };
  }
}
