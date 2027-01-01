/** One run in the browser: the live edge, and any earlier moment the user wants to look at. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StoredChapter, StoredEvent } from '../../../server/src/db.ts';
import { apply } from '../../../server/src/delta.ts';
import type { Message, Status } from '../../../server/src/sim.ts';
import type { World } from '../../../server/src/world.ts';
import type { ErrorInfo } from '../../../server/src/errors.ts';
import { api, infoOf, type RunDetail } from '../api.ts';

const PAGE = 160;
type Look = { step: number; state: World; events: StoredEvent[] };
const readingTime = (events: StoredEvent[]) => Math.min(9000, 500 + events.reduce((a, e) => a + (e.kind === 'speech' ? 500 + e.text.length * 38 : e.kind === 'thought' ? 0 : 450), 0));

export function useRun(id: number) {
  const [info, setInfo] = useState<RunDetail['run'] | null>(null);
  const [live, setLive] = useState<Look | null>(null);
  const [past, setPast] = useState<Look | null>(null);
  const [status, setStatus] = useState<Status>({ running: false, error: null, stopAt: null, thinking: [] });
  const [index, setIndex] = useState<number[]>([]);
  const [chapters, setChapters] = useState<StoredChapter[]>([]);
  const [marks, setMarks] = useState<StoredEvent[]>([]);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [connected, setConnected] = useState(true);
  const [replaying, setReplaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const liveRef = useRef<Look | null>(null), pastRef = useRef<Look | null>(null), asked = useRef(0);
  const putLive = (l: Look) => { liveRef.current = l; setLive(l); };
  const putPast = useCallback((l: Look | null) => { pastRef.current = l; setPast(l); }, []);

  const load = useCallback(async () => {
    try {
      const d = await api.run(id), events = await api.events(id, { step: d.step, limit: PAGE });
      setInfo(d.run); setStatus(d.status); setIndex(d.index); setChapters(d.chapters); setMarks(d.marks); putLive({ step: d.step, state: d.state, events }); setError(null);
    } catch (e) { setError(infoOf(e)); }
  }, [id]);

  useEffect(() => {
    let closed = false, busy = false; const waiting: Message[] = [];
    liveRef.current = null; setLive(null); putPast(null); setReplaying(false); setInfo(null);
    const take = (m: Message) => {
      const l = liveRef.current;
      if (m.type === 'status') setStatus(m.status);
      else if (m.type === 'chapter') setChapters((c) => (c.some((x) => x.id === m.chapter.id) ? c : [...c, m.chapter]));
      else if (l && m.n === l.step + 1) {
        putLive({ step: m.n, state: apply(l.state, m.patch) as World, events: [...l.events, ...m.events].slice(-600) });
        setIndex((i) => (i.length === m.n ? [...i, m.t] : i));
        const big = m.events.filter((e) => e.kind === 'god' || (e.weight >= 2 && e.kind !== 'relation')); if (big.length) setMarks((x) => [...x, ...big]);
      } else if (l && m.n > l.step + 1) void sync();
    };
    const sync = async () => { if (busy) return; busy = true; await load(); busy = false; if (closed) return; for (const m of waiting.splice(0)) if (m.type !== 'step' || m.n > (liveRef.current?.step ?? 0)) take(m); };
    const es = new EventSource(`/api/runs/${id}/stream`);
    es.onopen = () => setConnected(true); es.onerror = () => { setConnected(false); if (es.readyState === EventSource.CLOSED) void api.status().catch(() => {}); };
    es.onmessage = (e) => { const m = JSON.parse(e.data as string) as Message | { type: 'hello'; step: number }; if (m.type === 'hello') { if (liveRef.current?.step !== m.step) void sync(); } else if (busy) waiting.push(m); else take(m); };
    return () => { closed = true; es.close(); };
  }, [id, load, putPast]);

  /** Go to a step. The last request wins, so dragging along the timeline stays correct. */
  const goto = useCallback(async (step: number) => {
    const n = ++asked.current, edge = liveRef.current?.step ?? 0, s = Math.max(0, Math.min(step, edge));
    setReplaying(false);
    if (s >= edge) { putPast(null); return; }
    try { const [state, events] = await Promise.all([api.state(id, s), api.events(id, { step: s, limit: PAGE })]); if (n === asked.current) putPast({ step: s, state, events }); } catch (e) { setError(infoOf(e)); }
  }, [id, putPast]);
  const toLive = useCallback(() => { asked.current++; setReplaying(false); putPast(null); }, [putPast]);

  useEffect(() => {
    if (!replaying) return;
    let stop = false, timer = 0; type Range = Awaited<ReturnType<typeof api.range>>; let buffer: Range = { steps: [], events: [] };
    const next = async () => {
      const p = pastRef.current; if (stop || !p) return;
      let s = buffer.steps.find((x) => x.n === p.step + 1);
      if (!s) { try { buffer = await api.range(id, p.step + 1, p.step + 40); } catch (e) { setError(infoOf(e)); setReplaying(false); return; } s = buffer.steps[0]; }
      if (stop || pastRef.current !== p) return;
      if (!s) { setReplaying(false); putPast(null); return; }
      const events = buffer.events.filter((e) => e.step === s.n);
      putPast({ step: s.n, state: apply(p.state, s.patch) as World, events: [...p.events, ...events].slice(-600) });
      timer = window.setTimeout(next, readingTime(events) / speed);
    };
    timer = window.setTimeout(next, 150);
    return () => { stop = true; clearTimeout(timer); };
  }, [replaying, speed, id, putPast]);

  const older = useCallback(async () => {
    const target = pastRef.current ?? liveRef.current, first = target?.events[0];
    if (!target || !first) return false;
    const more = await api.events(id, { step: target.step, before: first.id, limit: PAGE }).catch(() => []);
    if (!more.length) return false;
    const add = (l: Look): Look => (l.events[0]?.id === first.id ? { ...l, events: [...more, ...l.events] } : l);
    if (pastRef.current) putPast(add(pastRef.current)); else if (liveRef.current) putLive(add(liveRef.current));
    return true;
  }, [id, putPast]);

  const look = past ?? live;
  return useMemo(() => ({ id, info, setInfo, look, live, isPast: !!past, status, index, chapters, marks, error, connected, goto, toLive, older, replaying, setReplaying, speed, setSpeed }),
    [id, info, look, live, past, status, index, chapters, marks, error, connected, goto, toLive, older, replaying, speed]);
}
export type RunStore = ReturnType<typeof useRun>;
/** First step at or after a moment. */
export const stepAt = (index: number[], t: number) => { let a = 0, b = index.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (index[m]! <= t) a = m; else b = m - 1; } return a; };
