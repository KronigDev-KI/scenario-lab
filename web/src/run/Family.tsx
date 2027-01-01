/** Who belongs to whom: the family of one person, and all families of a world. */
import { useState } from 'react';
import { AILS, ailsOf } from '../../../server/src/ails.ts';
import { APART, barren, kin, type Kin, mayCarry, mayLove, monthOf, months, parentsOf, partnerOf } from '../../../server/src/family.ts';
import type { Intervention } from '../../../server/src/god.ts';
import { grown } from '../../../server/src/minors.ts';
import { type Bond, BONDS, type Person, type World } from '../../../server/src/world.ts';
import { useT } from '../i18n/index.tsx';
import { Dot } from '../ui/ui.tsx';

type Change = Partial<Extract<Intervention, { type: 'person' }>>;
const ORDER: Kin[] = ['married', 'engaged', 'couple', 'parent', 'stepparent', 'child', 'stepchild', 'sibling', 'grandparent', 'grandchild', 'uncle', 'nephew', 'cousin'];

/** An age in the words people use: a baby is so many months old. */
export const useAge = () => { const t = useT(); return (w: World, p: Person) => (p.age < 2 && p.born !== undefined ? t.months(Math.max(0, months(p.alive ? w : { t: p.diedAt ?? w.t }, p))) : `${p.age}`); };

/** The selects that set a family, for somebody in a world. `locked` is a look into the past. */
export function FamilyFields({ w, p, set }: { w: World; p: Person; set: (x: Change) => void }) {
  const t = useT(), f = t.family, mate = partnerOf(w, p), parents = parentsOf(w, p), old = w.people.filter((o) => o !== p && o.age - p.age >= APART), free = w.people.filter((o) => o === mate || mayLove(w, p, o)), as: Bond = mate ? p.partner!.as : 'couple';
  const parent = (i: number) => <label key={i} className="lab">{f.parents[i]}<select className="field small" value={parents[i]?.id ?? ''} onChange={(e) => set({ parents: [...new Set([0, 1].map((k) => (k === i ? e.target.value : parents[k]?.id ?? '')).filter(Boolean))] })}><option value="">{f.nobody}</option>{old.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>;
  return <div className="family-fields">
    <label className="lab">{f.gender}<select className="field small" value={p.gender ?? ''} disabled={!!p.pregnant} onChange={(e) => e.target.value && set({ gender: e.target.value as 'man' | 'woman' })}>{!p.gender && <option value="">{f.open}</option>}{(['woman', 'man'] as const).map((g) => <option key={g} value={g}>{f.genders[g]}</option>)}</select></label>
    {grown(p) && p.alive && <label className="lab">{f.partner}<select className="field small" value={mate?.id ?? ''} onChange={(e) => set({ partner: e.target.value ? { person: e.target.value, as } : null })}><option value="">{f.nobody}</option>{free.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>}
    {mate && <label className="lab">{f.bond}<select className="field small" value={as} onChange={(e) => set({ partner: { person: mate.id, as: e.target.value as Bond } })}>{BONDS.map((b) => <option key={b} value={b}>{f.bonds[b]}</option>)}</select></label>}
    {p.alive && mayCarry(p) && <label className="lab">{f.pregnant}<select className="field small" value={p.pregnant ? monthOf(w, p) || 1 : ''} onChange={(e) => set({ pregnant: e.target.value ? Number(e.target.value) : null })}><option value="">{f.no}</option>{Array.from({ length: 9 }, (_, i) => <option key={i} value={i + 1}>{f.month(i + 1)}</option>)}</select></label>}
    {!!old.length && [0, 1].map(parent)}
    {grown(p) && p.alive && <label className="check"><input type="checkbox" checked={barren(p)} onChange={(e) => set({ sterile: e.target.checked })} />{f.sterile}</label>}
  </div>;
}

/** What somebody is ill with, and a list to change it. */
export function Ails({ p, locked, set }: { p: Person; locked: boolean; set: (x: Change) => void }) {
  const t = useT().ails, mine = ailsOf(p), [open, setOpen] = useState(false); if (!p.alive || (locked && !mine.length)) return null;
  return <section><h3>{t.title}</h3><p className={mine.length ? undefined : 'muted'}>{mine.map((x) => t.names[x]).join(', ') || t.none}</p>
    {!locked && <details className="family-edit" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}><summary>{t.change}</summary>{open && <div className="ails">{AILS.map((x) => <label key={x} className="check"><input type="checkbox" checked={mine.includes(x)} onChange={(e) => set({ ails: e.target.checked ? [...mine, x] : mine.filter((y) => y !== x) })} />{t.names[x]}</label>)}</div>}</details>}</section>;
}

export function FamilyOf({ w, p, locked, set, onPerson }: { w: World; p: Person; locked: boolean; set: (x: Change) => void; onPerson: (id: string) => void }) {
  const t = useT(), f = t.family, age = useAge(), [open, setOpen] = useState(false);
  const list = w.people.flatMap((o) => { const k = kin(w, p, o); return k ? [{ o, k }] : []; }).sort((a, b) => ORDER.indexOf(a.k) - ORDER.indexOf(b.k) || b.o.age - a.o.age), word = (k: Kin, o: Person) => f.kin[k][o.gender === 'man' ? 0 : o.gender === 'woman' ? 1 : 2];
  if (!list.length && !p.pregnant && locked) return null;
  return <section><h3>{f.title}</h3>
    {p.alive && p.pregnant && <p>{monthOf(w, p) ? f.expects(monthOf(w, p)) : f.unaware}</p>}
    {list.length ? <ul className="kin">{list.map(({ o, k }) => <li key={o.id}><button type="button" className="link" onClick={() => onPerson(o.id)}><Dot color={o.color} dead={!o.alive} />{o.name}</button><span>{word(k, o)}{o.alive ? `, ${age(w, o)}` : `, ${f.dead}`}</span></li>)}</ul> : !p.pregnant && <p className="muted">{f.alone}</p>}
    {!locked && <details className="family-edit" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}><summary>{f.change}</summary>{open && <FamilyFields w={w} p={p} set={set} />}</details>}
  </section>;
}

/** All families of a world: who is together, and whose children they have. */
export function Families({ w, onPerson }: { w: World; onPerson: (id: string) => void }) {
  const t = useT(), f = t.family, age = useAge(), groups = new Map<string, { heads: Person[]; kids: Person[] }>(), key = (l: Person[]) => l.map((p) => p.id).sort().join(' ');
  for (const p of w.people) { const o = partnerOf(w, p); if (o) groups.set(key([p, o]), { heads: [p, o].sort((a, b) => Number(b.gender === 'woman') - Number(a.gender === 'woman')), kids: [] }); }
  for (const c of w.people) { const heads = parentsOf(w, c); if (!heads.length) continue; const k = key(heads); (groups.get(k) ?? groups.set(k, { heads, kids: [] }).get(k)!).kids.push(c); }
  if (!groups.size) return null;
  const Name = ({ p }: { p: Person }) => <button type="button" className="link" onClick={() => onPerson(p.id)}><Dot color={p.color} dead={!p.alive} />{p.name}</button>;
  return <section className="families"><h3>{f.all}</h3><ul>{[...groups].map(([k, { heads, kids }]) => { const bond = heads.length === 2 && partnerOf(w, heads[0]!) === heads[1] ? heads[0]!.partner!.as : null; return <li key={k}>
    <div>{heads.map((p) => <Name key={p.id} p={p} />)}{bond && <span>{f.bonds[bond]}</span>}</div>
    {!!kids.length && <ul>{kids.sort((a, b) => b.age - a.age).map((c) => <li key={c.id}><Name p={c} /><span>{c.alive ? t.age(age(w, c)) : f.dead}</span></li>)}</ul>}</li>; })}</ul></section>;
}
