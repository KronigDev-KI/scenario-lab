/** Locked places: whom a door lets through and what a key does. These are rules, a text alone opens nothing. */
import { lockedIn } from './body.ts';
import { texts } from './i18n/index.ts';
import { itemsOf, newId, type Person, type Place, place, visibleItems, type World } from './world.ts';

/** Where a key is: with a person, or at a place, there perhaps hidden. By id in a world, by name in a draft. */
export type KeySpot = { person?: string | undefined; place?: string | undefined; hidden?: boolean | undefined };

export const hasKey = (w: World, p: Person | null, o: Place) => !!p && itemsOf(w, p.id).some((i) => i.opens === o.id);
export const keysOf = (w: World, o: Place) => w.items.filter((i) => i.opens === o.id && i.qty > 0);
/** The places next to this one that somebody gets to now. A locked place is shut on every side, from the inside as well. `forced` are doors that are about to give way. */
export function ways(w: World, from: Place, p: Person | null = null, forced: Place[] = []): Place[] {
  const passes = (o: Place) => !o.locked || forced.includes(o) || hasKey(w, p, o);
  return passes(from) ? from.exits.map((id) => place(w, id)).filter((o): o is Place => !!o && passes(o)) : [];
}
/** Kept in one place, by somebody or by a locked door they have no key to. */
export const shutIn = (w: World, p: Person) => { const here = place(w, p.placeId); return lockedIn(p) || (!!here?.locked && !hasKey(w, p, here)); };
/** The doors this person has a key to and stands in front of, or gets to in the course of an act. */
export const doorsOf = (w: World, p: Person, reach?: Place[]): Place[] => {
  const here = place(w, p.placeId); if (!here || p.bound) return [];
  return [here, ...(lockedIn(p) ? [] : reach ?? ways(w, here, p))].filter((o) => o.locked !== undefined && hasKey(w, p, o));
};

/** Doors in front of them whose key lies here in sight, or where they hid it themselves. */
export const handy = (w: World, p: Person): Place[] => {
  const here = place(w, p.placeId); if (!here || p.bound || lockedIn(p)) return [];
  const keys = visibleItems(w, p).filter((i) => i.opens), fits = (o: Place | undefined): o is Place => !!o && o.locked !== undefined && !hasKey(w, p, o) && keys.some((i) => i.opens === o.id);
  return [here, ...here.exits.map((id) => place(w, id))].filter(fits);
};

/** A broken lock no longer locks. Whoever was locked in comes out through an open door. */
export function setDoor(w: World, o: Place, now: 'locked' | 'open' | 'broken') {
  if (now === 'broken') delete o.locked; else o.locked = now === 'locked';
  if (now !== 'locked') for (const p of w.people) if (p.locked === o.id) delete p.locked;
}
/** Puts the key to a place where it should be. The one there is moves, so there are never suddenly two. */
export function putKey(w: World, o: Place, at: KeySpot) {
  o.locked ??= false;
  const spot = { ownerId: at.person ?? null, placeId: at.person ? null : at.place ?? null, hiddenBy: !at.person && at.hidden ? 'world' : null }, [old, ...more] = keysOf(w, o);
  if (old) { Object.assign(old, spot); w.items = w.items.filter((i) => !more.includes(i)); return old; }
  const key = { id: newId(w, 'i'), name: texts(w.language).door.key(o.name), kind: 'other' as const, qty: 1, ...spot, opens: o.id };
  w.items.push(key); return key;
}

const KEY = /schlüssel(?!\s*(?:bein|blume))|(?<!\p{L})keys?(?!\p{L})/iu;
export const isKey = (name: string) => KEY.test(name);
/** Which locked place a thing opens, going by its name: "cellar key", or just "key" where only one place has a lock. */
export function opensBy(w: World, name: string): string | undefined {
  if (!isKey(name)) return;
  const locks = w.places.filter((o) => o.locked !== undefined), said = name.toLowerCase(), named = locks.filter((o) => said.includes(o.name.toLowerCase()));
  return (named[0] ?? (locks.length === 1 && /^(?:schlüssel|keys?)$/i.test(name.trim()) ? locks[0] : undefined))?.id;
}
