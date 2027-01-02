import { ArrowLeft, Download } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { clockOf, dayOf } from '../../../server/src/world.ts';
import { type Act, api, infoOf } from '../api.ts';
import { errorText, LanguageSwitch, useT } from '../i18n/index.tsx';
import { Account } from '../Login.tsx';
import { ModelBadge } from '../ModelBadge.tsx';
import { useMood } from '../mood.ts';
import { moodOf } from '../stage/light.ts';
import type { Door } from '../stage/Stage.ts';
import { StageView } from '../stage/StageView.tsx';
import { useToast } from '../ui/ui.tsx';
import { Chronicle } from './Chronicle.tsx';
import { Feed } from './Feed.tsx';
import { God } from './God.tsx';
import { PersonPanel } from './PersonPanel.tsx';
import { Relations } from './Relations.tsx';
import { DoorMenu } from './Rooms.tsx';
import { Timeline } from './Timeline.tsx';
import { useRun } from './useRun.ts';

const TABS = ['feed', 'chronicle', 'relations'] as const;
type Tab = (typeof TABS)[number];

export function RunView({ id }: { id: number }) {
  const t = useT(), run = useRun(id), toast = useToast(), [tab, setTab] = useState<Tab>('feed'), [person, setPerson] = useState<string | null>(null), [title, setTitle] = useState(''), [door, setDoor] = useState<{ door: Door; at: { x: number; y: number } } | null>(null), onDoor = useCallback((d: Door, at: { x: number; y: number }) => setDoor({ door: d, at }), []), shutMenu = useCallback(() => setDoor(null), []);
  useEffect(() => { setPerson(null); setTab('feed'); }, [id]);
  useEffect(() => { if (run.info) { setTitle(run.info.title); document.title = `${run.info.title} · ${t.brand}`; } return () => { document.title = t.brand; }; }, [run.info, t]);
  const act = useCallback<Act>(async (a, done) => { const slow = setTimeout(() => toast(t.god.soon), 900); try { const r = await api.god(id, a); if (done) toast(done); return r; } catch (e) { toast(errorText(t, infoOf(e)), true); return null; } finally { clearTimeout(slow); } }, [id, toast, t]);
  useMood(run.look ? moodOf(run.look.state) : null);
  if (!run.look) return <div className="loading">{run.error ? <><p>{errorText(t, run.error)}</p><a className="btn" href="#/">{t.overview}</a></> : <p>{t.loading}</p>}</div>;
  const w = run.look.state, alive = w.people.filter((p) => p.alive).length;
  const branch = async () => { try { const r = await api.branch(id, run.look!.step, t.run.branchTitle(title.slice(0, 50), dayOf(w, w.t), clockOf(w, w.t))); toast(t.run.branched); location.hash = `#/run/${r.id}`; } catch (e) { toast(errorText(t, infoOf(e)), true); } };
  return (
    <div className="run">
      <header className="top">
        <a className="btn quiet icon" href="#/" aria-label={t.overview}><ArrowLeft size={18} /></a>
        <input className="title" aria-label={t.editor.title} maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} onBlur={() => { const n = title.trim(); if (!n) setTitle(run.info?.title ?? ''); else if (n !== run.info?.title) void api.rename(id, n).catch((e: unknown) => toast(errorText(t, infoOf(e)), true)); }} />
        <span className="muted alive">{t.alive(alive, w.people.length)}</span>
        <ModelBadge key={run.info?.modelUrl ?? ''} run={id} /><a className="btn quiet icon" href={api.exportUrl(id)} download title={t.run.export} aria-label={t.run.export}><Download size={17} /></a><LanguageSwitch /><Account />
      </header>
      <main className="scene">
        <StageView top={64} inset={run.isPast ? 28 : 92} world={w} events={run.look.events} selected={person} onSelect={setPerson} thinking={run.isPast ? [] : run.status.thinking} {...(!run.isPast && { onDoor })} />
        {door && !run.isPast && <DoorMenu w={w} act={act} door={door.door} at={door.at} onClose={shutMenu} />}
        {(run.status.error || !run.connected) && <p className="notice" role="alert">{!run.connected ? t.run.disconnected : `${errorText(t, run.status.error!)}${run.status.retrying ? ` ${t.run.retrying}` : ''}`}</p>}
        {run.status.jump && <p className="notice leaping" role="status"><span>{t.leap.running(Math.max(0, run.live!.state.t - run.status.jump.from), run.status.jump.until - run.status.jump.from)}</span><progress max={run.status.jump.until - run.status.jump.from} value={Math.max(0, run.live!.state.t - run.status.jump.from)} /></p>}
        {!run.isPast && run.info && <God w={w} act={act} id={id} modelUrl={run.info.modelUrl} onModel={(modelUrl) => run.setInfo((i) => i && { ...i, modelUrl })} resume={run.info.resume} onResume={(resume) => run.setInfo((i) => i && { ...i, resume })} />}
      </main>
      <aside className="panel">
        {person ? <PersonPanel key={person} w={w} id={person} act={act} locked={run.isPast} onBack={() => setPerson(null)} onPerson={setPerson} /> : <>
          <nav className="tabs" role="tablist">{TABS.map((k) => <button type="button" key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t.run.tabs[k]}</button>)}</nav>
          {tab === 'feed' && <Feed run={run} person={null} onPerson={setPerson} />}
          {tab === 'chronicle' && <Chronicle run={run} />}
          {tab === 'relations' && <Relations w={w} selected={null} onPerson={setPerson} />}</>}
      </aside>
      <Timeline run={run} act={act} onBranch={() => void branch()} />
    </div>
  );
}
