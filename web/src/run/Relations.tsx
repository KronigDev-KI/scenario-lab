import { useMemo, useState } from 'react';
import type { World } from '../../../server/src/world.ts';
import { useT } from '../i18n/index.tsx';
import { personColor } from '../colors.ts';
import { Families } from './Family.tsx';

/** Everybody on a circle, ordered so that people who like each other sit side by side. */
export function Relations({ w, selected, onPerson }: { w: World; selected: string | null; onPerson: (id: string) => void }) {
  const t = useT(), [hover, setHover] = useState<string | null>(null), focus = hover ?? selected;
  const { order, edges } = useMemo(() => {
    const bond = (a: string, b: string) => ((w.people.find((p) => p.id === a)?.relations[b]?.value ?? 0) + (w.people.find((p) => p.id === b)?.relations[a]?.value ?? 0)) / 2;
    const left = w.people.map((p) => p.id), order = [left.shift()!];
    while (left.length) { const last = order.at(-1)!; left.sort((a, b) => bond(last, b) - bond(last, a)); order.push(left.shift()!); }
    const edges = w.people.flatMap((p) => Object.entries(p.relations).filter(([id, r]) => Math.abs(r.value) >= 8 && w.people.some((o) => o.id === id)).map(([id, r]) => ({ from: p.id, to: id, ...r }))).sort((a, b) => Math.abs(a.value) - Math.abs(b.value));
    return { order, edges };
  }, [w]);
  const at = (id: string, r = 128) => { const a = (order.indexOf(id) / order.length) * Math.PI * 2 - Math.PI / 2; return [180 + Math.cos(a) * r, 172 + Math.sin(a) * r] as const; };
  const shown = edges.filter((e) => !focus || e.from === focus || e.to === focus), details = focus ? shown.filter((e) => e.from === focus).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)) : [...edges].reverse().slice(0, 8);
  const name = (id: string) => w.people.find((p) => p.id === id)?.name;
  return <div className="web">
    <svg viewBox="0 0 360 344" role="img" aria-label={t.relations.label}>
      {shown.map((e) => { const [x1, y1] = at(e.from, 118), [x2, y2] = at(e.to, 118), mx = 180 + ((x1 + x2) / 2 - 180) * 0.45 + (y2 - y1) * 0.06, my = 172 + ((y1 + y2) / 2 - 172) * 0.45 - (x2 - x1) * 0.06; return <path key={e.from + e.to} d={`M${x1} ${y1}Q${mx} ${my} ${x2} ${y2}`} className={e.value < 0 ? 'neg' : 'pos'} strokeWidth={0.8 + Math.abs(e.value) / 26} opacity={0.25 + Math.abs(e.value) / 135} />; })}
      {w.people.map((p) => { const [x, y] = at(p.id), [tx, ty] = at(p.id, 149); return <g key={p.id} className={`node${focus && focus !== p.id && !shown.some((e) => e.from === p.id || e.to === p.id) ? ' far' : ''}`} onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)} onClick={() => onPerson(p.id)}><circle cx={x} cy={y} r={9} fill={p.alive ? personColor(p.color) : 'var(--line-strong)'} /><text x={tx} y={ty + 4} textAnchor={Math.abs(tx - 180) < 30 ? 'middle' : tx < 180 ? 'end' : 'start'}>{p.name}</text></g>; })}
    </svg>
    <p className="legend"><i className="pos" />{t.relations.liking} <i className="neg" />{t.relations.dislike}</p>
    <h3>{focus ? t.relations.seenBy(name(focus) ?? '') : t.relations.strongest}</h3>
    {details.length ? <ul className="feelings">{details.map((e) => <li key={e.from + e.to}><b className={e.value < 0 ? 'neg' : 'pos'}>{e.value > 0 ? '+' : '−'}{Math.abs(Math.round(e.value))}</b><span>{!focus && `${name(e.from)} → `}{name(e.to)}<small>{e.note}</small></span></li>)}</ul> : <p className="muted">{t.relations.none}</p>}
    <Families w={w} onPerson={onPerson} />
  </div>;
}
