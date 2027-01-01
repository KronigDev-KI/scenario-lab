import { CloudLightning, DoorOpen, FastForward, PackagePlus, Send, SlidersHorizontal, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { ModelUrl } from '../../../server/src/build.ts';
import { YEAR } from '../../../server/src/family.ts';
import { LONGEST } from '../../../server/src/jump.ts';
import { PACES, type World } from '../../../server/src/world.ts';
import { useT } from '../i18n/index.tsx';
import { type Act, api } from '../api.ts';
import { Segments, useAct } from '../ui/ui.tsx';
import { GiveItem } from './PersonPanel.tsx';
import { Rooms } from './Rooms.tsx';

type Tab = 'item' | 'person' | 'room' | 'leap' | 'rules';

/** Minutes of each unit a jump is given in. */
const UNITS = { hours: 60, days: 1440, weeks: 10080, months: YEAR / 12, years: YEAR } as const;
type Unit = keyof typeof UNITS;
function Leap({ id, w, onDone }: { id: number; w: World; onDone: () => void }) {
  const t = useT().leap, run = useAct(), [n, setN] = useState('1'), [unit, setUnit] = useState<Unit>('years'), [busy, setBusy] = useState(false), minutes = Math.round(Number(n.replace(',', '.')) * UNITS[unit]), fits = minutes >= 60 && minutes <= LONGEST;
  return <form className="god-more leap-form" onSubmit={async (e) => { e.preventDefault(); if (!fits || busy) return; setBusy(true); if (await run(() => api.jump(id, minutes))) onDone(); setBusy(false); }}><h3>{t.title}</h3>
    <div className="row"><input className="field small num" inputMode="decimal" aria-label={t.amount} aria-invalid={!fits} value={n} onChange={(e) => setN(e.target.value)} /><select className="field small" aria-label={t.unit} value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>{(Object.keys(UNITS) as Unit[]).map((u) => <option key={u} value={u}>{t.units[u][Number(n) === 1 ? 0 : 1]}</option>)}</select><button type="submit" className="btn small" disabled={!fits || busy}>{t.go}</button></div>
    <small className={fits ? undefined : 'bad'} role={fits ? undefined : 'alert'}>{fits ? t.help : t.range}</small>{fits && w.rules.needs && <small>{t.needs}</small>}</form>;
}

export function RulesForm({ rules, onChange }: { rules: World['rules']; onChange: (r: Partial<World['rules']>) => void }) {
  const t = useT().rules;
  return <div className="rules">
    <div><span>{t.pace}</span><Segments label={t.pace} value={rules.pace} options={PACES.map((p) => [p, t.paces[p]])} onChange={(pace) => onChange({ pace })} /><small>{t.paceHelp[rules.pace]}</small></div>
    <div><span>{t.director}</span><Segments label={t.director} value={rules.director} options={([0, 1, 2] as const).map((n) => [n, t.directors[n]!])} onChange={(director) => onChange({ director })} /><small>{t.directorHelp}</small></div>
    <label className="check"><input type="checkbox" checked={rules.needs} onChange={(e) => onChange({ needs: e.target.checked })} />{t.needs}</label>
    <label className="check"><input type="checkbox" checked={rules.death} onChange={(e) => onChange({ death: e.target.checked })} />{t.death}</label>
    <label className="check"><input type="checkbox" checked={rules.illness !== false} onChange={(e) => onChange({ illness: e.target.checked })} />{t.illness}</label>
  </div>;
}

/** The address of a model server for one world alone. Empty means the shared one. */
export function ModelField({ value, onChange, onDone }: { value: string; onChange: (v: string) => void; onDone?: () => void }) {
  const ui = useT(), t = ui.rules, bad = !!value.trim() && !ModelUrl.safeParse(value).success;
  return <div className="own-model"><label className="lab">{t.model}<input className="field small" type="url" inputMode="url" autoComplete="off" spellCheck={false} maxLength={500} placeholder={t.modelShared} aria-invalid={bad} aria-describedby="model-help" value={value} onChange={(e) => onChange(e.target.value)} onBlur={onDone} onKeyDown={(e) => { if (e.key === 'Enter' && onDone) { e.preventDefault(); e.currentTarget.blur(); } }} /></label>
    <small id="model-help" className={bad ? 'bad' : undefined} role={bad ? 'alert' : undefined}>{bad ? t.modelBad : t.modelHelp}</small></div>;
}
function OwnModel({ id, url, onSaved }: { id: number; url: string | null; onSaved: (url: string | null) => void }) {
  const t = useT().rules, run = useAct(), [v, set] = useState(url ?? '');
  const save = async () => { const next = v.trim() || null; if (next === url || (next && !ModelUrl.safeParse(next).success)) return; if (await run(() => api.setModel(id, next), next ? t.modelSet : t.modelReset)) onSaved(next); };
  return <ModelField value={v} onChange={set} onDone={() => void save()} />;
}

/** Whether this world goes on by itself after the server was down. */
function Resume({ id, on, onSaved }: { id: number; on: boolean; onSaved: (on: boolean) => void }) {
  const t = useT().rules, run = useAct();
  return <div className="own-model"><label className="check"><input type="checkbox" checked={on} aria-describedby="resume-help" onChange={async (e) => { const next = e.target.checked; onSaved(next); if (!await run(() => api.setResume(id, next))) onSaved(!next); }} />{t.resume}</label><small id="resume-help">{t.resumeHelp}</small></div>;
}

export function God({ w, act, id, modelUrl, onModel, resume, onResume }: { w: World; act: Act; id: number; modelUrl: string | null; onModel: (url: string | null) => void; resume: boolean; onResume: (on: boolean) => void }) {
  const ui = useT(), t = ui.god, [tab, setTab] = useState<Tab | null>(null), [text, setText] = useState(''), [busy, setBusy] = useState(false), [where, setWhere] = useState(w.places[0]!.id);
  const empty = { name: '', age: 35, gender: '' as '' | 'man' | 'woman', role: '', character: '', goal: '', limits: '', secret: '' }, [n, setN] = useState(empty);
  const place = w.places.some((p) => p.id === where) ? where : w.places[0]!.id;
  const Places = <select className="field small" aria-label={ui.editor.place} value={place} onChange={(e) => setWhere(e.target.value)}>{w.places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>;
  const toggle = (x: Tab) => setTab(tab === x ? null : x);
  return <div className="god-dock">
    {tab === 'item' && <div className="god-more"><h3>{t.itemTitle}</h3>{Places}<GiveItem label={t.put} onGive={(name, kind, qty) => act({ type: 'item', name, kind, qty, placeId: place }, t.putDone(name))} /></div>}
    {tab === 'person' && <form className="god-more newcomer" onSubmit={async (e) => { e.preventDefault(); if (await act({ type: 'arrive', ...n, gender: n.gender || undefined, placeId: place }, t.arrived(n.name))) { setN(empty); setTab(null); } }}><h3>{t.personTitle}</h3>
      <div className="row"><input required className="field small grow" placeholder={ui.editor.name} aria-label={ui.editor.name} maxLength={24} value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} /><input required className="field small num" type="number" min={0} max={110} aria-label={ui.editor.age} value={n.age} onChange={(e) => setN({ ...n, age: Number(e.target.value) })} /><select className="field small" aria-label={ui.family.gender} value={n.gender} onChange={(e) => setN({ ...n, gender: e.target.value as typeof n.gender })}><option value="">{ui.family.gender}</option>{(['woman', 'man'] as const).map((g) => <option key={g} value={g}>{ui.family.genders[g]}</option>)}</select>{Places}</div>
      <input required className="field small" placeholder={t.role} aria-label={ui.editor.role} maxLength={80} value={n.role} onChange={(e) => setN({ ...n, role: e.target.value })} /><input required className="field small" placeholder={t.character} aria-label={ui.editor.character} maxLength={400} value={n.character} onChange={(e) => setN({ ...n, character: e.target.value })} />
      <input required className="field small" placeholder={t.goal} aria-label={ui.editor.goal} maxLength={300} value={n.goal} onChange={(e) => setN({ ...n, goal: e.target.value })} /><input className="field small" placeholder={t.limits} aria-label={ui.editor.limits} maxLength={400} value={n.limits} onChange={(e) => setN({ ...n, limits: e.target.value })} /><div className="row"><input className="field small grow" placeholder={ui.editor.secret} aria-label={ui.editor.secret} maxLength={300} value={n.secret} onChange={(e) => setN({ ...n, secret: e.target.value })} /><button type="submit" className="btn small">{t.letIn}</button></div></form>}
    {tab === 'room' && <Rooms w={w} act={act} onDone={() => setTab(null)} />}
    {tab === 'leap' && <Leap id={id} w={w} onDone={() => setTab(null)} />}
    {tab === 'rules' && <div className="god-more"><h3>{ui.rules.title}</h3><RulesForm rules={w.rules} onChange={(r) => void act({ type: 'rules', ...r })} /><Resume id={id} on={resume} onSaved={onResume} /><OwnModel key={id} id={id} url={modelUrl} onSaved={onModel} /></div>}
    <form className="god-bar" onSubmit={async (e) => { e.preventDefault(); if (!text.trim() || busy) return; setBusy(true); if (await act({ type: 'event', text: text.trim() })) setText(''); setBusy(false); }}>
      <CloudLightning size={18} aria-hidden /><input placeholder={t.placeholder} aria-label={t.label} maxLength={600} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} />
      <button type="submit" className="btn primary small" aria-label={t.send} disabled={!text.trim() || busy}><Send size={16} className="only-small" /><span>{busy ? t.sending : t.send}</span></button>
      <button type="button" className="btn quiet icon" aria-pressed={tab === 'item'} title={t.addItem} aria-label={t.addItem} onClick={() => toggle('item')}><PackagePlus size={18} /></button>
      <button type="button" className="btn quiet icon" aria-pressed={tab === 'person'} title={t.addPerson} aria-label={t.addPerson} onClick={() => toggle('person')}><UserPlus size={18} /></button>
      <button type="button" className="btn quiet icon" aria-pressed={tab === 'room'} title={ui.room.title} aria-label={ui.room.title} onClick={() => toggle('room')}><DoorOpen size={18} /></button>
      <button type="button" className="btn quiet icon" aria-pressed={tab === 'leap'} title={ui.leap.title} aria-label={ui.leap.title} onClick={() => toggle('leap')}><FastForward size={18} /></button>
      <button type="button" className="btn quiet icon" aria-pressed={tab === 'rules'} title={t.rules} aria-label={t.rules} onClick={() => toggle('rules')}><SlidersHorizontal size={18} /></button>
    </form></div>;
}
