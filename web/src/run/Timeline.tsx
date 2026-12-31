import { Pause, Play, Radio, Rewind, Split } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { clockOf, dayOf, PACES } from '../../../server/src/world.ts';
import { HOURS } from '../stage/light.ts';
import { useT } from '../i18n/index.tsx';
import { api } from '../api.ts';
import { Segments, useAct } from '../ui/ui.tsx';
import type { Intervention } from '../../../server/src/god.ts';
import { type RunStore, stepAt } from './useRun.ts';

const GOALS = [['endless', null], ['hours', 6], ['day', 24], ['days3', 72], ['days10', 240]] as const;

export function Timeline({ run, act: god, onBranch }: { run: RunStore; act: (a: Intervention) => Promise<boolean>; onBranch: () => void }) {
  const act = useAct(), bar = useRef<HTMLDivElement>(null), [hover, setHover] = useState<number | null>(null), drag = useRef(false), [ghost, setGhost] = useState<number | null>(null), wait = useRef(0), [menu, setMenu] = useState(false);
  const texts = useT(), l = texts.time, w = run.look!.state, end = Math.max(60, run.live!.state.t), t = ghost ?? w.t, pct = (x: number) => (x / end) * 100;
  /** The sky as it was: night, dawn, day and dusk of every day, side by side. */
  const sky = useMemo(() => { const stops: string[] = []; for (let d = 0; d <= Math.ceil((w.startMinute + end) / 1440); d++) for (const h of HOURS) { const at = ((d * 1440 + h[0] * 60 - w.startMinute) / end) * 100; if (at > -400 && at < 500) stops.push(`${h[5]} ${at.toFixed(2)}%`); } return `linear-gradient(to right, ${stops.join(', ')})`; }, [end, w.startMinute]);
  /** Tension draws the hills in front of it. */
  const hills = useMemo(() => {
    const p: [number, number][] = [[0, 90], ...run.chapters.map((c): [number, number] => [((c.t0 + c.t1) / 2 / end) * 1000, 88 - c.tension * 0.62])], last = p.at(-1)!; p.push([1000, last[1]]);
    return `M0 100L0 ${p[0]![1]}${p.slice(1).map(([x, y], i) => { const [a, b] = p[i]!, m = (a + x) / 2; return `C${m} ${b} ${m} ${y} ${x} ${y}`; }).join('')}L1000 100Z`;
  }, [run.chapters, end]);
  const days = useMemo(() => Array.from({ length: Math.floor((w.startMinute + end) / 1440) }, (_, i) => (i + 1) * 1440 - w.startMinute), [end, w.startMinute]);
  const at = (e: { clientX: number }) => { const r = bar.current!.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * end; };
  const seek = (x: number, now = false) => { setGhost(x); clearTimeout(wait.current); wait.current = window.setTimeout(async () => { await run.goto(stepAt(run.index, x)); setGhost(null); }, now ? 0 : 90); };
  const chapter = hover === null ? null : run.chapters.find((c) => hover >= c.t0 && hover <= c.t1), mark = hover === null ? null : run.marks.filter((m) => Math.abs(pct(m.t) - pct(hover)) < 0.7).sort((a, b) => b.weight - a.weight)[0];
  const { running, stopAt } = run.status;

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if ((e.target as HTMLElement).closest('input,textarea,select,button,[role=slider]')) return;
    if (e.key === ' ') { e.preventDefault(); if (run.isPast) run.setReplaying(!run.replaying); else void act(() => (running ? api.pause(run.id) : api.play(run.id))); }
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
        <button type="button" className={running ? 'btn' : 'btn primary'} onClick={() => void act(() => (running ? api.pause(run.id) : api.play(run.id)))}>{running ? <Pause size={16} /> : <Play size={16} />}{running ? l.pause : l.play}</button>
        <div className="goal"><button type="button" className="btn" aria-expanded={menu} onClick={() => setMenu(!menu)}>{running && stopAt !== null ? l.until(dayOf(w, stopAt), clockOf(w, stopAt)) : l.runUntil}</button>
          {menu && <div className="menu"><Segments label={texts.rules.pace} value={w.rules.pace} options={PACES.map((p) => [p, texts.rules.paces[p]])} onChange={(pace) => void god({ type: 'rules', pace })} />{GOALS.map(([k, h]) => <button type="button" key={k} onClick={() => { setMenu(false); void act(() => api.play(run.id, h)); }}>{l.goals[k]}</button>)}</div>}</div>
        <button type="button" className="btn quiet rewind" aria-label={l.fromStart} disabled={run.live!.step < 1} onClick={() => void run.goto(0)}><Rewind size={16} /><span>{l.fromStart}</span></button></>}
      <p className="clock"><b>{clockOf(w, t)}</b> {texts.day(dayOf(w, t))}{run.isPast && <span> · {l.past}</span>}</p>
    </div>
    <div className="track" ref={bar} role="slider" tabIndex={0} aria-label={l.timeline} aria-valuemin={0} aria-valuemax={end} aria-valuenow={Math.round(t)} aria-valuetext={texts.moment(dayOf(w, t), clockOf(w, t))}
      onPointerDown={(e) => { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); seek(at(e), true); }} onPointerMove={(e) => { const x = at(e); setHover(x); if (drag.current) seek(x); }} onPointerUp={() => { drag.current = false; }} onPointerLeave={() => setHover(null)}
      onKeyDown={(e) => { const d = { ArrowLeft: -30, ArrowRight: 30, PageDown: -360, PageUp: 360 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); seek(Math.max(0, Math.min(end, t + d))); } if (e.key === 'End') run.toLive(); if (e.key === 'Home') seek(0); }}>
      <div className="rail" style={{ background: sky }}><svg className="hills" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden><path d={hills} /></svg>
        <i className="ahead" style={{ transform: `scaleX(${1 - pct(t) / 100})` }} />
        {run.marks.filter((m) => m.kind !== 'relation').slice(-240).map((m) => <i key={m.id} className={`mark ${m.kind}`} style={{ left: `${pct(m.t)}%` }} />)}</div>
      <div className="days" aria-hidden>{days.map((d, i) => (days.length < 14 || i % Math.ceil(days.length / 10) === 0) && pct(d) < 95 && <span key={d} style={{ left: `${pct(d)}%` }}>{texts.day(i + 2)}</span>)}</div>
      <i className="head" style={{ left: `${pct(t)}%` }} />
      {hover !== null && <div className="tip" style={{ left: `clamp(130px, ${pct(hover)}%, calc(100% - 130px))` }}><b>{texts.moment(dayOf(w, hover), clockOf(w, hover))}</b>{(mark || chapter) && <span>{mark ? mark.text : chapter!.title}</span>}</div>}
    </div>
  </div>;
}
