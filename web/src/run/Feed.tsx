import { ArrowDown, HeartCrack, HeartPulse, Swords } from 'lucide-react';
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { StoredEvent } from '../../../server/src/db.ts';
import { clockOf, dayOf, type World } from '../../../server/src/world.ts';
import { useT } from '../i18n/index.tsx';
import { personColor } from '../colors.ts';
import type { RunStore } from './useRun.ts';

function Line({ e, w, onPerson }: { e: StoredEvent; w: World; onPerson: (id: string) => void }) {
  const t = useT(), who = w.people.find((p) => p.id === e.actorId), to = w.people.find((p) => p.id === e.targetId);
  const Name = ({ p }: { p: NonNullable<typeof who> }) => <button type="button" className="who" style={{ '--c': personColor(p.color) } as React.CSSProperties} onClick={() => onPerson(p.id)}>{p.name}</button>;
  /** Color every name inside a sentence of the engine. */
  const named = (sentence: string): ReactNode => { const names = w.people.map((p) => p.name).sort((a, b) => b.length - a.length); return sentence.split(new RegExp(`(?<![\\p{L}])(${names.map((n) => n.replace(/[^\p{L} ]/gu, '')).join('|')})(?![\\p{L}])`, 'u')).map((x, i) => { const p = i % 2 ? w.people.find((q) => q.name === x) : null; return p ? <Name key={i} p={p} /> : x; }); };
  switch (e.kind) {
    case 'speech': return <p className={e.quiet ? 'say quiet' : 'say'}>{who && <Name p={who} />}{to && <span className="to"> {e.quiet ? t.feed.whispers(to.name) : t.feed.to(to.name)}</span>}<span className="words">{e.text}</span></p>;
    case 'thought': return <p className="think">{who && <Name p={who} />} <em>{e.text}</em></p>;
    case 'relation': return <p className={(e.delta ?? 0) < 0 ? 'rel down' : 'rel up'}>{(e.delta ?? 0) < 0 ? <HeartCrack size={14} /> : <HeartPulse size={14} />}<span>{who && <Name p={who} />} {t.feed.about(to?.name ?? '')}: {e.text}</span>{!!Math.round(e.delta ?? 0) && <b>{(e.delta ?? 0) > 0 ? '+' : '−'}{Math.abs(Math.round(e.delta!))}</b>}</p>;
    case 'fight': return <p className="act fight"><Swords size={14} /><span>{named(e.text)}</span></p>;
    case 'death': return <p className="act death">{named(e.text)}</p>;
    case 'god': return <p className="act god">{named(e.text)}</p>;
    case 'world': return <p className="act world">{named(e.text)}</p>;
    default: return <p className={`act w${e.weight}`}>{named(e.text)}</p>;
  }
}

export function Feed({ run, onPerson, person }: { run: RunStore; onPerson: (id: string) => void; person: string | null }) {
  const t = useT(), [thoughts, setThoughts] = useState(true), [onlyBig, setOnlyBig] = useState(false);
  const box = useRef<HTMLDivElement>(null), stick = useRef(true), keep = useRef<number | null>(null), loading = useRef(false), [away, setAway] = useState(false);
  const w = run.look!.state, all = run.look!.events;
  const list = useMemo(() => all.filter((e) => (thoughts || e.kind !== 'thought') && (!onlyBig || e.weight >= 1 || e.kind === 'speech') && (!person || e.actorId === person || e.targetId === person)), [all, thoughts, onlyBig, person]);
  const blocks = useMemo(() => { const out: { key: string; t: number; placeId: string | null; events: StoredEvent[] }[] = []; for (const e of list) { const b = out.at(-1); if (b && b.t === e.t && b.placeId === e.placeId) b.events.push(e); else out.push({ key: `${e.id}`, t: e.t, placeId: e.placeId, events: [e] }); } return out; }, [list]);

  useLayoutEffect(() => { const el = box.current!; if (keep.current !== null) { el.scrollTop += el.scrollHeight - keep.current; keep.current = null; } else if (stick.current) el.scrollTop = el.scrollHeight; }, [blocks]);
  useEffect(() => { stick.current = true; setAway(false); box.current!.scrollTop = box.current!.scrollHeight; }, [run.isPast, person]);
  const onScroll = async () => {
    const el = box.current!, end = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    stick.current = end; setAway(!end);
    if (el.scrollTop < 200 && !loading.current) { loading.current = true; keep.current = el.scrollHeight; if (!await run.older()) keep.current = null; loading.current = false; }
  };
  let day = -1;
  return (
    <div className="feed-wrap">
      <div className="feed-tools">
        <label className="check"><input type="checkbox" checked={thoughts} onChange={(e) => setThoughts(e.target.checked)} />{t.feed.thoughts}</label>
        <label className="check"><input type="checkbox" checked={onlyBig} onChange={(e) => setOnlyBig(e.target.checked)} />{t.feed.hideSmall}</label>
      </div>
      <div className="feed" ref={box} onScroll={onScroll}>
        {!blocks.length && <p className="empty">{run.status.running ? t.feed.first : t.feed.empty}</p>}
        {blocks.map((b, i) => { const d = dayOf(w, b.t), head = d !== day; day = d; const prev = blocks[i - 1]; return (
          <section key={b.key} className="moment">
            {head && <h3>{t.day(d)}</h3>}
            {(head || prev?.t !== b.t || prev?.placeId !== b.placeId) && <button type="button" className="time" title={t.feed.jump} onClick={() => void run.goto(b.events.at(-1)!.step)}><b>{clockOf(w, b.t)}</b> {w.places.find((p) => p.id === b.placeId)?.name ?? t.feed.everywhere}</button>}
            {b.events.map((e) => <Line key={e.id} e={e} w={w} onPerson={onPerson} />)}
          </section>); })}
      </div>
      {away && <button type="button" className="btn jump" onClick={() => { stick.current = true; box.current!.scrollTo({ top: box.current!.scrollHeight, behavior: 'smooth' }); }}><ArrowDown size={15} />{t.feed.down}</button>}
    </div>
  );
}
