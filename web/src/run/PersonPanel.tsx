import { ArrowLeft, X } from 'lucide-react';
import { useState } from 'react';
import { bodyLook, itemTruth } from '../../../server/src/body.ts';
import { shutIn } from '../../../server/src/doors.ts';
import type { Intervention } from '../../../server/src/god.ts';
import { clockOf, dayOf, ITEM_KINDS, type ItemKind, type World } from '../../../server/src/world.ts';
import type { Act } from '../api.ts';
import { useT } from '../i18n/index.tsx';
import { infant } from '../../../server/src/family.ts';
import { Confirm, Dot, EditText, Meter } from '../ui/ui.tsx';
import { Ails, FamilyOf, useAge } from './Family.tsx';

export function GiveItem({ onGive, label }: { onGive: (name: string, kind: ItemKind, qty: number) => Promise<unknown>; label: string }) {
  const t = useT(), [name, setName] = useState(''), [kind, setKind] = useState<ItemKind>('food'), [qty, setQty] = useState(1);
  return <form className="row" onSubmit={async (e) => { e.preventDefault(); if (name.trim() && await onGive(name.trim(), kind, qty)) setName(''); }}>
    <input className="field small grow" placeholder={t.god.itemPlaceholder} aria-label={t.god.itemName} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
    <select className="field small" aria-label={t.editor.kind} value={kind} onChange={(e) => setKind(e.target.value as ItemKind)}>{ITEM_KINDS.map((k) => <option key={k} value={k}>{t.kinds[k]}</option>)}</select>
    <input className="field small num" type="number" min={1} max={999} aria-label={t.editor.amount} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(999, Number(e.target.value) || 1)))} />
    <button type="submit" className="btn small" disabled={!name.trim()}>{label}</button></form>;
}

export function PersonPanel({ w, id, act, onBack, onPerson, locked }: { w: World; id: string; act: Act; onBack: () => void; onPerson: (id: string) => void; locked: boolean }) {
  const p = w.people.find((x) => x.id === id);
  const ui = useT(), t = ui.person, age = useAge(), [thought, setThought] = useState('');
  if (!p) return null;
  const set = (o: Partial<Extract<Intervention, { type: 'person' }>>) => void act({ type: 'person', person: id, ...o });
  const place = w.places.find((x) => x.id === p.placeId), own = w.items.filter((i) => i.ownerId === id), hidden = w.items.filter((i) => i.hiddenBy === id && i.placeId);
  const states = p.alive ? [...((p.out ?? 0) > w.t ? [t.states.out] : []), ...(p.bound ? [t.states.bound] : []), ...(shutIn(w, p) ? [t.states.locked] : []), ...(p.ill?.some((i) => i.from <= w.t && i.until > w.t) ? [t.states.ill] : [])] : [];
  const holder = w.people.find((x) => p.carriedBy?.includes(x.id)), held = !!p.bound || (p.out ?? 0) > w.t || shutIn(w, p);
  const told = p.alive ? [] : w.people.filter((x) => x !== p && x.alive && (x.knows ? x.knows[p.id] === true : true));
  return (
    <div className="sheet">
      <header><button type="button" className="btn quiet icon" aria-label={t.back} onClick={onBack}><ArrowLeft size={18} /></button><h2><Dot color={p.color} dead={!p.alive} />{p.name}</h2><span className="muted">{age(w, p)}, {p.role}</span></header>
      <div className="sheet-body">
        <p className="lead">{p.alive ? <>{(p.out ?? 0) > w.t ? t.states.out : p.sleeping ? t.asleep : t.mood(p.mood)}<span className="muted"> · {place?.name}</span></> : <>{t.died(dayOf(w, p.diedAt ?? 0), clockOf(w, p.diedAt ?? 0))}<span className="muted"> · {p.cause}</span></>}</p>
        {p.alive && p.plan && <p className="plan">{t.plan(p.plan)}</p>}
        {!locked && p.alive && !infant(p) && <form className="whisper" onSubmit={async (e) => { e.preventDefault(); if (thought.trim() && await act({ type: 'whisper', person: id, text: thought.trim() }, t.whispered(p.name))) setThought(''); }}>
          <input className="field grow" placeholder={t.whisper(p.name)} aria-label={t.thought} maxLength={400} value={thought} onChange={(e) => setThought(e.target.value)} /><button type="submit" className="btn" disabled={!thought.trim()}>{t.whisperSend}</button></form>}
        {!!states.length && <div className="states" role="status">{states.map((s) => <span key={s}>{s}</span>)}{held && !locked && <button type="button" className="btn small" onClick={() => set({ free: true })}>{t.free}</button>}</div>}
        {holder && <p className="muted">{t.carriedBy(holder.name)}</p>}
        {!p.alive && <section><h3>{t.body}</h3><p>{place?.name}: {bodyLook(w, p)}.</p><p className="muted">{told.length ? t.bodyKnown(told.map((x) => x.name).join(', ')) : t.bodyUnknown}</p></section>}
        {p.alive && <div className="meters">
          <Meter label={t.health} value={p.health} tone="good" disabled={locked || !p.alive} onChange={(v) => set({ health: v })} />
          {w.rules.needs && <><Meter label={t.hunger} value={p.needs.hunger} tone="bad" disabled={locked || !p.alive} onChange={(v) => set({ hunger: v })} /><Meter label={t.thirst} value={p.needs.thirst} tone="bad" disabled={locked || !p.alive} onChange={(v) => set({ thirst: v })} /></>}
          <Meter label={t.fatigue} value={p.needs.fatigue} tone="bad" disabled={locked || !p.alive} onChange={(v) => set({ fatigue: v })} />
          <Meter label={t.stress} value={p.needs.stress} tone="bad" disabled={locked || !p.alive} onChange={(v) => set({ stress: v })} />
        </div>}
        <Ails p={p} locked={locked} set={set} />
        <FamilyOf w={w} p={p} locked={locked} set={set} onPerson={onPerson} />
        {p.self && <section><h3>{t.self(p.name)}</h3><p>{p.self}</p></section>}
        {(p.alive || !!own.length) && <section><h3>{t.carries}</h3>
          {own.length ? <ul className="things">{own.map((i) => <li key={i.id}><span>{i.qty > 1 && `${i.qty}× `}{itemTruth(w, i)}</span>{!locked && <button type="button" className="btn quiet icon tiny" aria-label={t.takeAway(i.name)} onClick={() => void act({ type: 'removeItem', item: i.id })}><X size={14} /></button>}</li>)}</ul> : <p className="muted">{t.nothing}</p>}
          {!!hidden.length && <p className="muted">{t.hid(hidden.map((i) => `${i.qty}× ${itemTruth(w, i)} (${w.places.find((x) => x.id === i.placeId)?.name})`).join(', '))}</p>}
          {!locked && p.alive && <GiveItem label={t.give} onGive={(name, kind, qty) => act({ type: 'item', name, kind, qty, person: id })} />}</section>}
        <section><h3>{t.views}</h3>
          <div className="relations">{w.people.filter((o) => o.id !== id).sort((a, b) => Math.abs(p.relations[b.id]?.value ?? 0) - Math.abs(p.relations[a.id]?.value ?? 0)).map((o) => { const r = p.relations[o.id]; return (
            <div key={o.id} className="relation"><button type="button" className="link" onClick={() => onPerson(o.id)}><Dot color={o.color} dead={!o.alive} />{o.name}</button><Meter label="" min={-100} value={r?.value ?? 0} tone="both" disabled={locked} onChange={(v) => void act({ type: 'relation', from: id, to: o.id, value: v, note: r?.note ?? '' })} />{r?.note && <p>{r.note}</p>}</div>); })}</div></section>
        <section><h3>{t.about(p.name)}</h3>
          <label className="lab">{ui.editor.character}<EditText label={ui.editor.character} value={p.character} disabled={locked} onSave={(v) => v && set({ character: v })} /></label>
          <label className="lab">{ui.editor.goal}<EditText label={ui.editor.goal} value={p.goal} max={300} disabled={locked} onSave={(v) => v && set({ goal: v })} /></label>
          <label className="lab">{ui.editor.limits}<EditText label={ui.editor.limits} value={p.limits ?? ''} empty={t.limitsDefault} disabled={locked} onSave={(v) => v && set({ limits: v })} /></label>
          <label className="lab">{ui.editor.secret}<EditText label={ui.editor.secret} value={p.secret} max={300} disabled={locked} onSave={(v) => v && set({ secret: v })} /></label></section>
        <section><h3>{t.memories}</h3>
          <ul className="memories">{p.memories.filter((m) => m.weight >= 1.5).sort((a, b) => b.weight - a.weight || b.t - a.t).slice(0, 14).map((m, i) => <li key={`${m.t}${i}`}><time>{ui.moment(dayOf(w, m.t), clockOf(w, m.t))}</time><span>{m.text}</span>{!locked && <button type="button" className="btn quiet tiny" onClick={() => void act({ type: 'forget', person: id, t: m.t, text: m.text })}>{t.forget}</button>}</li>)}</ul></section>
        {!locked && <section className="fate"><h3>{t.fate}</h3>
          {p.alive ? <div className="row"><select className="field small grow" aria-label={t.moveLabel} value={p.placeId} onChange={(e) => set({ placeId: e.target.value })}>{w.places.map((x) => <option key={x.id} value={x.id}>{x.id === p.placeId ? t.isHere(x.name) : t.move(x.name)}</option>)}</select>
            <Confirm ask={t.killAsk(p.name)} onYes={() => void act({ type: 'kill', person: id, cause: t.killCause })}>{t.kill}</Confirm></div>
            : <button type="button" className="btn" onClick={() => void act({ type: 'revive', person: id })}>{t.revive}</button>}</section>}
      </div>
    </div>
  );
}
