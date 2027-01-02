import { Lock, LockOpen } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { keysOf, type KeySpot } from '../../../server/src/doors.ts';
import { GROUNDS, type Place, type World } from '../../../server/src/world.ts';
import type { Act } from '../api.ts';
import { useT } from '../i18n/index.tsx';
import { type Door, sideAt } from '../stage/Stage.ts';
import { Segments, useToast } from '../ui/ui.tsx';

/** What a lock is like in a form. `null` for the key means that there is none, and no lock at all is an open place. */
export type LockDraft = { key: KeySpot | null } | undefined;
type Ground = (typeof GROUNDS)[number];
type Choice = [value: string, label: string];

/** Open or locked, and where the key is. The draft names people and places, a living world knows them by id. */
export function LockFields({ value, onChange, people, places, first = null }: { value: LockDraft; onChange: (v: LockDraft) => void; people: Choice[]; places: Choice[]; /** Where the key is when somebody locks it. */ first?: KeySpot | null }) {
  const t = useT().lock, key = value?.key, how = !key ? 'none' : key.person !== undefined ? 'person' : key.hidden ? 'hidden' : 'place';
  const pick = (h: string) => onChange({ key: h === 'none' ? null : h === 'person' ? { person: people[0]![0] } : { place: key?.place ?? places[0]![0], ...(h === 'hidden' && { hidden: true }) } });
  return <div className="lock-fields"><Segments label={t.label} value={value ? 'locked' : 'open'} options={[['open', t.open], ['locked', t.locked]]} onChange={(v) => onChange(v === 'open' ? undefined : value ?? { key: first })} />
    {value && <><select className="field small" aria-label={t.key} value={how} onChange={(e) => pick(e.target.value)}><option value="none">{t.none}</option>{!!people.length && <option value="person">{t.person}</option>}<option value="place">{t.place}</option><option value="hidden">{t.hidden}</option></select>
      {how === 'person' && <select className="field small" aria-label={t.person} value={key!.person} onChange={(e) => onChange({ key: { person: e.target.value } })}>{people.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>}
      {(how === 'place' || how === 'hidden') && <select className="field small" aria-label={t.place} value={key!.place} onChange={(e) => onChange({ key: { ...key, place: e.target.value } })}>{places.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>}</>}</div>;
}

/** Where the key to a place is now. */
const spotOf = (w: World, o: Place): KeySpot | null => { const k = keysOf(w, o)[0]; return !k ? null : k.ownerId ? { person: k.ownerId } : { place: k.placeId ?? '', ...(k.hiddenBy && { hidden: true }) }; };
const same = (a: KeySpot | null, b: KeySpot | null) => a?.person === b?.person && a?.place === b?.place && !!a?.hidden === !!b?.hidden;

/** A key inside the room it opens helps nobody outside, so it is only offered if it is there already. */
export const outside = (places: Choice[], id: string, spot?: KeySpot | null) => { const rest = places.filter(([v]) => v !== id || spot?.place === id); return rest.length ? rest : places; };

/** The corners of the picture as they lie on the screen: behind on top, in front below. */
const CORNERS = [2, 3, 1, 0] as const;

function NewRoom({ w, act, people, places, onDone }: { w: World; act: Act; people: Choice[]; places: Choice[]; onDone: () => void }) {
  const ui = useT(), t = ui.room, toast = useToast(), [text, setText] = useState(''), [exits, setExits] = useState<string[]>(places.length === 1 ? [places[0]![0]] : []), [always, setAlways] = useState(false), [corner, setCorner] = useState(-1), [lock, setLock] = useState<LockDraft>(), [busy, setBusy] = useState(false);
  const [own, setOwn] = useState<{ name: string; ground: Ground | ''; size: number; indoor: '' | 'in' | 'out' }>({ name: '', ground: '', size: 0, indoor: '' });
  const next = exits.filter((id) => w.places.some((o) => o.id === id)), full = w.places.length >= 16;
  const add = async () => {
    setBusy(true);
    const r = await act({ type: 'place', text: text.trim(), exits: next, always, ...(corner >= 0 && { side: sideAt(corner) }), ...(own.name.trim() && { name: own.name.trim() }), ...(own.ground && { ground: own.ground }), ...(own.size && { size: own.size }), ...(own.indoor && { indoor: own.indoor === 'in' }), ...(lock && { lock }) }, t.added);
    setBusy(false); if (!r) return; if (r.elsewhere) toast(t.elsewhere); onDone();
  };
  if (full) return <p className="muted" role="status">{ui.errors.places_full()}</p>;
  return <form className="room-form" onSubmit={(e) => { e.preventDefault(); if (text.trim() && next.length && !busy) void add(); }}>
    <textarea className="field" rows={2} maxLength={600} aria-label={t.text} placeholder={t.placeholder} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} />
    <fieldset><legend>{t.next}</legend><div className="picks">{places.map(([id, n]) => <label key={id} className="pick"><input type="checkbox" checked={next.includes(id)} onChange={() => setExits(next.includes(id) ? next.filter((x) => x !== id) : [...next, id])} />{n}</label>)}</div></fieldset>
    <fieldset><legend>{t.how}</legend><Segments label={t.how} value={always ? 'always' : 'now'} options={[['now', t.now], ['always', t.always]]} onChange={(v) => setAlways(v === 'always')} /><small>{always ? t.alwaysHelp : t.nowHelp}</small></fieldset>
    <fieldset><legend>{ui.lock.label}</legend><LockFields value={lock} onChange={setLock} people={people} places={places} /></fieldset>
    <details><summary>{t.more}</summary><div className="room-more">
      <label className="lab">{ui.editor.name}<input className="field small" maxLength={40} placeholder={t.free} value={own.name} onChange={(e) => setOwn({ ...own, name: e.target.value })} /></label>
      <label className="lab">{ui.editor.ground}<select className="field small" value={own.ground} onChange={(e) => setOwn({ ...own, ground: e.target.value as Ground | '' })}><option value="">{t.free}</option>{GROUNDS.map((g) => <option key={g} value={g}>{ui.grounds[g]}</option>)}</select></label>
      <label className="lab">{ui.editor.size}<select className="field small" value={own.size} onChange={(e) => setOwn({ ...own, size: Number(e.target.value) })}><option value={0}>{t.free}</option>{ui.editor.sizes.map((n, k) => <option key={n} value={k + 1}>{n}</option>)}</select></label>
      <label className="lab">{t.roof}<select className="field small" value={own.indoor} onChange={(e) => setOwn({ ...own, indoor: e.target.value as '' | 'in' | 'out' })}><option value="">{t.free}</option><option value="in">{t.inside}</option><option value="out">{t.outside}</option></select></label>
      <div className="lab"><span id="side">{t.side}</span><div className="corners" role="radiogroup" aria-labelledby="side"><button type="button" role="radio" aria-checked={corner < 0} onClick={() => setCorner(-1)}>{t.free}</button>{CORNERS.map((c) => <button type="button" key={c} role="radio" aria-checked={corner === c} onClick={() => setCorner(c)}>{t.corners[c]}</button>)}</div></div></div></details>
    <button type="submit" className="btn primary" disabled={!text.trim() || !next.length || busy}>{busy ? t.adding : t.add}</button></form>;
}

function Locks({ w, act, people, places }: { w: World; act: Act; people: Choice[]; places: Choice[] }) {
  const ui = useT(), t = ui.lock, [at, setAt] = useState(places[0]![0]), [draft, setDraft] = useState<{ v: LockDraft } | null>(null), o = w.places.find((x) => x.id === at) ?? w.places[0]!;
  const spot = spotOf(w, o), now: LockDraft = o.locked ? { key: spot } : undefined, v = draft ? draft.v : now, moved = !!v && !same(v.key, spot), holder = spot?.person && !people.some(([id]) => id === spot.person) ? w.people.find((p) => p.id === spot.person) : undefined;
  const save = async () => { if (await act({ type: 'lock', place: o.id, locked: !!v, ...(moved && { key: v!.key }) }, v ? t.nowLocked(o.name) : t.nowOpen(o.name))) setDraft(null); };
  return <div className="room-form"><select className="field small" aria-label={ui.editor.place} value={o.id} onChange={(e) => { setAt(e.target.value); setDraft(null); }}>{w.places.map((x) => <option key={x.id} value={x.id}>{x.name}{x.locked ? ` (${t.locked})` : ''}</option>)}</select>
    <LockFields value={v} onChange={(x) => setDraft({ v: x })} people={holder ? [...people, [holder.id, holder.name]] : people} places={outside(places, o.id, spot)} first={spot} />
    {!v && spot && <small>{t.keyStays}</small>}{v && !v.key && <small>{t.noneHelp}</small>}
    <button type="button" className="btn primary" disabled={!!v === !!o.locked && !moved} onClick={() => void save()}>{t.save}</button></div>;
}

/** What a click on a door or on the name of a room offers. A locked door opens at once, an open one is shut by locking one of the rooms it belongs to. */
export function DoorMenu({ w, act, door, at, onClose }: { w: World; act: Act; door: Door; at: { x: number; y: number }; onClose: () => void }) {
  const t = useT().lock, box = useRef<HTMLDivElement>(null), rooms = door.places.flatMap((id) => w.places.find((o) => o.id === id) ?? []), shut = rooms.filter((o) => o.locked), nowhere = door.out || (rooms.length === 1 && !rooms[0]!.exits.length);
  useEffect(() => { box.current?.querySelector('button')?.focus(); const f = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) onClose(); }; addEventListener('pointerdown', f); addEventListener('keydown', f); return () => { removeEventListener('pointerdown', f); removeEventListener('keydown', f); }; }, [onClose]);
  const turn = async (list: typeof rooms, locked: boolean) => { onClose(); for (const o of list) if (!await act({ type: 'lock', place: o.id, locked }, (locked ? t.nowLocked : t.nowOpen)(o.name))) return; };
  return <div ref={box} className="menu door-menu" role="dialog" aria-label={t.door} style={{ left: `clamp(8px, ${Math.round(at.x)}px, calc(100% - 268px))`, top: `clamp(64px, ${Math.round(at.y + 8)}px, calc(100% - 190px))` }}>
    <b>{rooms.map((o) => o.name).join(' / ')}</b>
    {nowhere && <small>{t.wayOut}</small>}
    {shut.length ? <button type="button" onClick={() => void turn(shut, false)}><LockOpen size={16} />{rooms.length > 1 ? t.unlock : t.unlockOne(rooms[0]!.name)}</button>
      : !nowhere && <>{rooms.map((o) => <button type="button" key={o.id} onClick={() => void turn([o], true)}><Lock size={16} />{t.lockOne(o.name)}</button>)}<small>{t.all}</small></>}</div>;
}

/** Adds rooms to a living world, and locks and unlocks the ones that are there. */
export function Rooms({ w, act, onDone }: { w: World; act: Act; onDone: () => void }) {
  const t = useT().room, [tab, setTab] = useState<'new' | 'locks'>('new'), people = w.people.filter((p) => p.alive).map((p): Choice => [p.id, p.name]), places = w.places.map((o): Choice => [o.id, o.name]);
  return <div className="god-more rooms"><Segments label={t.title} value={tab} options={[['new', t.title], ['locks', t.locks]]} onChange={setTab} />
    {tab === 'new' ? <NewRoom w={w} act={act} people={people} places={places} onDone={onDone} /> : <Locks w={w} act={act} people={people} places={places} />}</div>;
}
