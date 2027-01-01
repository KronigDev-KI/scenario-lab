import { Pause, Play, Radio, Rewind, Split, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { clockOf, dayOf, PACES } from '../../../server/src/world.ts';
import { HOURS } from '../stage/light.ts';
import { useT } from '../i18n/index.tsx';
import { type Act, api } from '../api.ts';
import { Segments, useAct } from '../ui/ui.tsx';
import type { StoredEvent } from '../../../server/src/db.ts';
import { scaleOf } from './scale.ts';
import { type RunStore, stepAt } from './useRun.ts';

const GOALS = [['endless', null], ['hours', 6], ['day', 24], ['days3', 72], ['days10', 240]] as const;

/** What the user changed, gathered where the pins would cover each other. */
type Pin = { at: number; list: StoredEvent[] };
const PIN = 15, SHOWN = 5;

export function Timeline({ run, act: god, onBranch }: { run: RunStore; act: Act; onBranch: () => void }) {
  const act = useAct(), bar = useRef<HTMLDivElement>(null), [hover, setHover] = useState<number | null>(null), drag = useRef(false), [ghost, setGhost] = useState<number | null>(null), wait = useRef(0), [menu, setMenu] = useState(false);
  const texts = useT(), l = texts.time, w = run.look!.state, end = Math.max(60, run.live!.state.t), t = ghost ?? w.t, scale = useMemo(() => scaleOf(run.index, end), [run.index, end]), pct = (x: number) => (scale.to(x) / scale.width) * 100;
  /** All days that were lived through, by the moment they begin. */
  const days = useMemo(() => { const out: number[] = []; let i = 0; for (let d = 1440 - w.startMinute; d <= end; d += 1440) { const l = scale.leaps[i]; if (l && d > l.from) { if (d < l.to) d = l.to - (l.to + w.startMinute) % 1440; i++; if (d < l.to) continue; } out.push(d); } return out; }, [end, w.startMinute, scale]);
  /** The sky as it was: night, dawn, day and dusk of every day, side by side. After some months they would only flicker, so it stays bright. */
  const sky = useMemo(() => {
    if (days.length > 90) return HOURS[4]![5];
    const stops: string[] = [], leap = (m: number) => scale.leaps.some((l) => m > l.from && m < l.to);
    for (const d of [-w.startMinute, ...scale.leaps.map((l) => l.to - (l.to + w.startMinute) % 1440), ...days].sort((a, b) => a - b)) for (const h of HOURS) { const m = d + h[0] * 60; if (!leap(m)) stops.push(`${h[5]} ${((m < 0 ? m : scale.to(m)) / scale.width * 100).toFixed(2)}%`); }
    return `linear-gradient(to right, ${stops.join(', ')})`;
  }, [days, scale, w.startMinute]);
  /** Tension draws the hills in front of it. */
  const hills = useMemo(() => {
    const p: [number, number][] = [[0, 90], ...run.chapters.map((c): [number, number] => [scale.to((c.t0 + c.t1) / 2) / scale.width * 1000, 88 - c.tension * 0.62])], last = p.at(-1)!; p.push([1000, last[1]]);
    return `M0 100L0 ${p[0]![1]}${p.slice(1).map(([x, y], i) => { const [a, b] = p[i]!, m = (a + x) / 2; return `C${m} ${b} ${m} ${y} ${x} ${y}`; }).join('')}L1000 100Z`;
  }, [run.chapters, scale]);
  const at = (e: { clientX: number }) => { const r = bar.current!.getBoundingClientRect(); return scale.from(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * scale.width); };
  const seek = (x: number, now = false) => { setGhost(x); clearTimeout(wait.current); wait.current = window.setTimeout(async () => { await run.goto(stepAt(run.index, x)); setGhost(null); }, now ? 0 : 90); };
  const { running, stopAt, jump } = run.status;

  const [wide, setWide] = useState(900), [open, setOpen] = useState<number | null>(null), list = useRef<HTMLDivElement>(null);
  useEffect(() => { const o = new ResizeObserver(([e]) => setWide(e!.contentRect.width || 900)); o.observe(bar.current!); return () => o.disconnect(); }, []);
  /** Never cut short, however long the world has lived: what the user did is the one thing they look for here. */
  const pins = useMemo(() => {
    const out: Pin[] = [];
    for (const m of run.marks.filter((x) => x.kind === 'god' || x.kind === 'relation')) { const p = out.at(-1); if (p && ((scale.to(m.t) - scale.to(p.at)) / scale.width) * wide < PIN) p.list.push(m); else out.push({ at: m.t, list: [m] }); }
    return out;
  }, [run.marks, scale, wide]);
  const others = useMemo(() => run.marks.filter((m) => m.kind !== 'god' && m.kind !== 'relation').slice(-240), [run.marks]);
  const chapter = hover === null ? null : run.chapters.find((c) => hover >= c.t0 && hover <= c.t1), mark = hover === null ? null : others.filter((m) => Math.abs(pct(m.t) - pct(hover)) < 0.7).sort((a, b) => b.weight - a.weight)[0];
  /** Feelings the user set in a world from before 0.4 only have a reason, no sentence. */
  const says = (m: StoredEvent) => { const name = (id: string | null) => run.live!.state.people.find((p) => p.id === id)?.name ?? '?'; return m.kind === 'relation' ? `${name(m.actorId)} → ${name(m.targetId)}: ${(m.delta ?? 0) > 0 ? '+' : ''}${m.delta ?? 0}, ${m.text}` : m.text; };
  const near = hover === null ? undefined : pins.map((p) => ({ p, far: Math.abs(scale.to(p.at) - scale.to(hover)) / scale.width * wide })).filter((x) => x.far < 9).sort((a, b) => a.far - b.far)[0]?.p;
  const shown = open === null ? undefined : pins.find((p) => p.list.some((m) => m.id === open));
  useEffect(() => { if (open === null) return; const out = (e: Event) => { if (!(e.target as HTMLElement).closest('.pin-list, .pin')) setOpen(null); }, esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); }; list.current?.focus(); addEventListener('pointerdown', out); addEventListener('keydown', esc); return () => { removeEventListener('pointerdown', out); removeEventListener('keydown', esc); }; }, [open]);

  /** What stands below: how long each leap was, and as many days as there is room for. */
  const labels = useMemo(() => {
    const out = scale.leaps.map((x) => ({ at: pct(x.from), text: l.leapt(x.to - x.from), leap: true })), room = 7400 / wide, clear = (at: number) => at < 95 && out.every((o) => Math.abs(o.at - at) > room * (o.leap || o.at > at ? 1.25 : 1));
    for (const step of [Math.ceil(days.length / 10)]) days.forEach((d, i) => { if ((days.length < 14 || i % step === 0) && clear(pct(d))) out.push({ at: pct(d), text: texts.day(dayOf(w, d)), leap: false }); });
    return out;
  }, [scale, days, wide, texts, w.startMinute]);

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if ((e.target as HTMLElement).closest('input,textarea,select,button,[role=slider]')) return;
    if (e.key === ' ') { e.preventDefault(); if (run.isPast) run.setReplaying(!run.replaying); else void act(() => (running || jump ? api.pause(run.id) : api.play(run.id))); }
    if (e.key === 'ArrowLeft') void run.goto(run.look!.step - 1); if (e.key === 'ArrowRight' && run.isPast) void run.goto(run.look!.step + 1);
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  useEffect(() => { if (!menu) return; const f = (e: Event) => { if (!(e.target as HTMLElement).closest('.goal')) setMenu(false); }; addEventListener('pointerdown', f); return () => removeEventListener('pointerdown', f); }, [menu]);

  return <div className={run.isPast ? 'time-bar past' : 'time-bar'}>
    <div className="transport">
      {run.isPast ? <>
        <button type="button" className="btn primary" onClick={() => run.setReplaying(!run.replaying)}>{run.replaying ? <Pause size={16} /> : <Play size={16} />}{run.replaying ? l.stop : l.replay}</button>
        <button type="button" className="btn" onClick={() => run.setSpeed(run.speed === 1 ? 2 : run.speed === 2 ? 5 : 1)} aria-label={l.speed}>{run.speed}×</button>
        <button type="button" className="btn" onClick={onBranch}><Split size={16} />{l.branch}</button>
        <button type="button" className="btn" onClick={run.toLive}><Radio size={16} />{l.present}</button></>
        : <>
        <button type="button" className={running || jump ? 'btn' : 'btn primary'} onClick={() => void act(() => (running || jump ? api.pause(run.id) : api.play(run.id)))}>{running || jump ? <Pause size={16} /> : <Play size={16} />}{jump ? l.endLeap : running ? l.pause : l.play}</button>
        <div className="goal"><button type="button" className="btn" aria-expanded={menu} disabled={!!jump} onClick={() => setMenu(!menu)}>{running && stopAt !== null ? l.until(dayOf(w, stopAt), clockOf(w, stopAt)) : l.runUntil}</button>
          {menu && <div className="menu"><Segments label={texts.rules.pace} value={w.rules.pace} options={PACES.map((p) => [p, texts.rules.paces[p]])} onChange={(pace) => void god({ type: 'rules', pace })} />{GOALS.map(([k, h]) => <button type="button" key={k} onClick={() => { setMenu(false); void act(() => api.play(run.id, h)); }}>{l.goals[k]}</button>)}</div>}</div>
        <button type="button" className="btn quiet rewind" aria-label={l.fromStart} disabled={run.live!.step < 1} onClick={() => void run.goto(0)}><Rewind size={16} /><span>{l.fromStart}</span></button></>}
      <p className="clock"><b>{clockOf(w, t)}</b> {texts.day(dayOf(w, t))}{run.isPast && <span> · {l.past}</span>}</p>
    </div>
    <div className="track" ref={bar} role="slider" tabIndex={0} aria-label={l.timeline} aria-valuemin={0} aria-valuemax={end} aria-valuenow={Math.round(t)} aria-valuetext={texts.moment(dayOf(w, t), clockOf(w, t))}
      onPointerDown={(e) => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); seek(at(e), true); }} onPointerMove={(e) => { const x = at(e); setHover(x); if (drag.current) seek(x); }} onPointerUp={() => { drag.current = false; }} onPointerLeave={() => setHover(null)}
      onKeyDown={(e) => { const d = { ArrowLeft: -30, ArrowRight: 30, PageDown: -360, PageUp: 360 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); seek(Math.max(0, Math.min(end, t + d))); } if (e.key === 'End') run.toLive(); if (e.key === 'Home') seek(0); }}>
      <div className="rail" style={{ background: sky }}><svg className="hills" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden><path d={hills} /></svg>
        {scale.leaps.map((x) => <i key={x.from} className="leap" style={{ left: `${pct(x.from)}%`, width: `${pct(x.to) - pct(x.from)}%` }} />)}
        <i className="ahead" style={{ transform: `scaleX(${1 - pct(t) / 100})` }} />
        {others.map((m) => <i key={m.id} className={`mark ${m.kind}`} style={{ left: `${pct(m.t)}%` }} />)}</div>
      <div className="days" aria-hidden>{labels.map((x) => <span key={x.at} className={x.leap ? 'over' : undefined} style={{ left: `${x.at}%` }}>{x.text}</span>)}</div>
      <i className="head" style={{ left: `${pct(t)}%` }} />
      <div className="pins">{pins.map((p) => <button type="button" key={p.list[0]!.id} className="pin" data-on={p === shown || undefined} style={{ left: `${pct(p.at)}%` }} aria-expanded={p === shown} aria-label={`${l.yours(p.list.length)}, ${texts.moment(dayOf(w, p.at), clockOf(w, p.at))}`}
        onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} onClick={() => { setOpen(p === shown ? null : p.list[0]!.id); setHover(null); }}>{p.list.length > 1 && <b>{p.list.length > 99 ? '99+' : p.list.length}</b>}</button>)}</div>
      {shown && <div className="pin-list" ref={list} tabIndex={-1} role="dialog" aria-label={l.yours(shown.list.length)} style={{ left: `clamp(min(170px, 50%), ${pct(shown.at)}%, calc(100% - min(170px, 50%)))` }} onPointerDown={(e) => e.stopPropagation()} onPointerMove={(e) => { e.stopPropagation(); setHover(null); }} onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation(); }}>
        <header><b>{l.yours(shown.list.length)}</b><button type="button" className="btn quiet icon tiny" aria-label={l.close} onClick={() => setOpen(null)}><X size={14} /></button></header>
        <ul>{shown.list.map((m, i) => <li key={m.id}><button type="button" title={l.goThere} onClick={() => { setOpen(null); void run.goto(m.step); }}>{shown.list[i - 1]?.t !== m.t && <time>{texts.moment(dayOf(w, m.t), clockOf(w, m.t))}</time>}{says(m)}</button></li>)}</ul></div>}
      {hover !== null && !shown && <div className="tip" style={{ left: `clamp(130px, ${pct(hover)}%, calc(100% - 130px))` }}><b>{texts.moment(dayOf(w, hover), clockOf(w, hover))}</b>{near && <ul>{near.list.slice(0, SHOWN).map((m) => <li key={m.id}>{says(m)}</li>)}{near.list.length > SHOWN && <li className="more">{l.more(near.list.length - SHOWN)}</li>}</ul>}{!near && (mark || chapter) && <span>{mark ? mark.text : chapter!.title}</span>}{near && mark && <span>{mark.text}</span>}</div>}
    </div>
  </div>;
}
