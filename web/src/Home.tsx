import { ArrowRight, Download, Minus, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clockOf, dayOf, type World } from '../../server/src/world.ts';
import { castOf } from '../../server/src/cast.ts';
import type { InventStage } from '../../server/src/mind.ts';
import { LanguageSwitch, useI18n } from './i18n/index.tsx';
import { api, type DraftInfo, invent, type RunInfo } from './api.ts';
import { Account } from './Login.tsx';
import { ModelBadge } from './ModelBadge.tsx';
import { localMood, useMood } from './mood.ts';
import { showcase } from './showcase.ts';
import { moodOf } from './stage/light.ts';
import { StageView } from './stage/StageView.tsx';
import { Confirm, useAct } from './ui/ui.tsx';

const STAGES: InventStage[] = ['world', 'people', 'things'];

export function Home() {
  const { t, language } = useI18n(), act = useAct(), [idea, setIdea] = useState(''), [count, setCount] = useState(10), [stage, setStage] = useState<InventStage | null>(null), abort = useRef<AbortController | null>(null);
  const [runs, setRuns] = useState<RunInfo[] | null>(null), [drafts, setDrafts] = useState<DraftInfo[]>([]), [show, setShow] = useState<{ run: RunInfo; world: World } | null>(null);
  /** A number in the text sets the number of people. Whoever changes it afterwards keeps their choice. */
  const write = (text: string) => { const n = castOf(text).total; if (n && n !== castOf(idea).total) setCount(n); setIdea(text); };
  const load = useCallback(async () => { const r = await act(() => Promise.all([api.runs(), api.drafts()])); if (r) { setRuns(r[0]); setDrafts(r[1]); } else setRuns((x) => x ?? []); }, [act]);
  useEffect(() => { void load(); return () => abort.current?.abort(); }, [load]);
  // The stage shows the world under the pointer, otherwise the one that lives or was last seen.
  const [near, setNear] = useState<number | null>(null), top = runs?.find((r) => r.id === near) ?? runs?.find((r) => r.running) ?? runs?.[0];
  const village = useMemo(() => { const d = new Date(); return showcase(d.getHours() * 60 + d.getMinutes()); }, []);
  useMood(show ? moodOf(show.world) : runs && !runs.length ? localMood() : null);
  useEffect(() => { if (!top) { setShow(null); return; } let stop = false; const f = (first = false) => { if (first || !document.hidden) api.run(top.id).then((d) => !stop && setShow({ run: top, world: d.state })).catch(() => {}); }; f(true); const timer = top.running ? setInterval(f, 6000) : 0; return () => { stop = true; clearInterval(timer); }; }, [top?.id, top?.running]);
  const create = async () => {
    if (idea.trim().length < 3) return;
    abort.current = new AbortController(); setStage('world');
    const id = await act(async () => { try { return await invent(idea.trim(), count, language, setStage, abort.current!.signal); } catch (e) { if (abort.current?.signal.aborted) return undefined; throw e; } });
    setStage(null); if (id) location.hash = `#/draft/${id}`;
  };
  return <div className="home">
    <header className="top"><span className="brand">{t.brand}</span><span className="grow" /><ModelBadge /><LanguageSwitch /><Account /></header>
    <main>
      <section className="ask">
        <h1>{t.home.title}</h1>
        <form onSubmit={(e) => { e.preventDefault(); void create(); }}>
          <textarea className="field" rows={4} maxLength={3000} aria-label={t.home.label} placeholder={t.home.placeholder} value={idea} disabled={!!stage} onChange={(e) => write(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void create(); }} />
          <div className="row"><div className="stepper"><button type="button" className="btn quiet icon" aria-label={t.home.fewer} disabled={count <= 1 || !!stage} onClick={() => setCount(count - 1)}><Minus size={16} /></button><output aria-live="polite">{t.people(count)}</output><button type="button" className="btn quiet icon" aria-label={t.home.more} disabled={count >= 20 || !!stage} onClick={() => setCount(count + 1)}><Plus size={16} /></button></div>
            <span className="grow" />{stage && <button type="button" className="btn quiet" onClick={() => abort.current?.abort()}>{t.cancel}</button>}<button type="submit" className="btn primary" disabled={idea.trim().length < 3 || !!stage}>{stage ? t.home.creating : t.home.create}</button></div>
          {stage && <ol className="stages">{STAGES.map((s) => <li key={s} data-state={s === stage ? 'now' : STAGES.indexOf(s) < STAGES.indexOf(stage) ? 'done' : 'next'}>{t.home.stages[s]}</li>)}</ol>}
        </form>
        {!stage && <div className="ideas">{t.home.ideas.map(([name, text, n]) => <button type="button" key={name} className="btn" onClick={() => { setIdea(text); setCount(n); }}>{name}</button>)}</div>}
      </section>
      {!!runs?.length && <section className="list"><h2>{t.home.worlds}</h2><ul>{runs.map((r) => <li key={r.id} className={r.id === show?.run.id ? 'shown' : ''} onPointerEnter={() => setNear(r.id)} onFocus={() => setNear(r.id)}><a href={`#/run/${r.id}`}><b>{r.title}</b><span>{r.running && <i className="live">{t.home.running}</i>}{t.moment(dayOf(r, r.t), clockOf(r, r.t))} · {t.alive(r.alive, r.people)}{r.parentId && ` · ${t.home.branch}`}</span></a><a className="btn quiet small export" href={api.exportUrl(r.id)} download title={t.home.export(r.title)} aria-label={t.home.export(r.title)}><Download size={16} /></a><Confirm className="btn quiet danger small" ask={t.home.removeAsk} onYes={() => void act(() => api.deleteRun(r.id)).then(load)}><Trash2 size={16} aria-label={t.home.remove(r.title)} /></Confirm></li>)}</ul></section>}
      {!!drafts.length && <section className="list"><h2>{t.home.drafts}</h2><ul>{drafts.map((d) => <li key={d.id}><a href={`#/draft/${d.id}`}><b>{d.title}</b><span>{t.people(d.people)} · {d.idea}</span></a><Confirm className="btn quiet danger small" ask={t.home.removeAsk} onYes={() => void act(() => api.deleteDraft(d.id)).then(load)}><Trash2 size={16} aria-label={t.home.remove(d.title)} /></Confirm></li>)}</ul></section>}
    </main>
    {show ? <a className="preview" href={`#/run/${show.run.id}`} aria-label={t.home.open(show.run.title)}><StageView key={show.run.id} world={show.world} interactive={false} labels={false} inset={96} top={76} /><span className="preview-text"><b>{show.run.title}</b><span>{t.moment(dayOf(show.world, show.world.t), clockOf(show.world, show.world.t))}</span><ArrowRight size={18} /></span></a>
      : runs && !runs.length && <div className="preview" aria-hidden><StageView world={village} interactive={false} labels={false} /></div>}
  </div>;
}
