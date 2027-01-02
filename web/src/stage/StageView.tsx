import { Lock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { StoredEvent } from '../../../server/src/db.ts';
import { enters } from '../../../server/src/words.ts';
import type { World } from '../../../server/src/world.ts';
import { personColor } from '../colors.ts';
import { useT } from '../i18n/index.tsx';
import { type Door, Stage } from './Stage.ts';

type Bubble = { id: number; actor: string; text: string; kind: string; until: number };
type Props = { world: World; events?: StoredEvent[]; selected?: string | null; onSelect?: (id: string | null) => void; thinking?: string[]; interactive?: boolean; labels?: boolean; inset?: number; top?: number; /** Somebody wants to open or close a door, or the doors of a room by its name. */ onDoor?: (d: Door, at: { x: number; y: number }) => void };

export function StageView({ world, events = [], selected = null, onSelect, thinking = [], interactive = true, labels = true, inset = 24, top = 20, onDoor }: Props) {
  const t = useT();
  const host = useRef<HTMLDivElement>(null), stage = useRef<Stage | null>(null), tags = useRef(new Map<string, HTMLElement>());
  const [bubbles, setBubbles] = useState<Bubble[]>([]), [failed, setFailed] = useState(false);
  const last = useRef<number | null>(null), select = useRef(onSelect);
  select.current = onSelect;

  useEffect(() => {
    let s: Stage;
    try {
      s = new Stage(host.current!, (people, places) => {
        // Names that would cover each other move up one line.
        const taken: { x: number; y: number; w: number }[] = [];
        for (const a of people.sort((p, q) => q.y - p.y)) { const w = (tags.current.get(a.id)?.lastElementChild as HTMLElement | null)?.textContent!.length! * 7 + 20 || 60; for (let hit; (hit = taken.find((o) => Math.abs(o.x - a.x) < (o.w + w) / 2 && Math.abs(o.y - a.y) < 20));) a.y = hit.y - 20.5; taken.push({ x: a.x, y: a.y, w }); }
        // The name of a place looks for a free spot on its own floor. Anywhere else it would name the wrong place, so it hides.
        for (const a of places) {
          const small = innerWidth <= 560, el = tags.current.get(a.id), w = (el?.textContent?.length ?? 8) * (small ? 6.4 : 7.8) + (el?.querySelector('svg') ? 16 : 0), clear = (w: number) => a.spots.find((s) => !taken.some((o) => Math.abs(o.x - s.x) < (o.w + w) / 2 && s.y + 9 > o.y - 21 && s.y - 9 < o.y));
          // Where the name finds no room, the lock alone still shows that nobody gets in.
          const full = clear(w), free = full ?? (el?.querySelector('svg') ? clear(18) : undefined); el?.classList.toggle('short', !full && !!free);
          if (!free) a.visible = false; else if (a.visible) { a.x = free.x; a.y = free.y; taken.push({ x: a.x, y: a.y + 10, w: full ? w : 18 }); }
        }
        for (const a of [...people, ...places]) { const el = tags.current.get(a.id); if (el) { el.style.transform = `translate(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px)`; el.style.visibility = a.visible ? 'visible' : 'hidden'; } }
      }, interactive);
    } catch { setFailed(true); return; }
    s.inset = inset; s.top = top;
    s.selected = selected;
    s.onPick = (id) => select.current?.(id);
    stage.current = s;
    return () => { s.destroy(); stage.current = null; };
  }, [interactive, inset, top]);

  useEffect(() => { const s = stage.current; if (s) { s.onDoor = onDoor ?? null; s.doorHint = t.lock.hint; } }, [onDoor, t, interactive, inset, top]);
  useEffect(() => { stage.current?.update(world); }, [world, interactive, inset, top]);
  useEffect(() => { if (stage.current) { stage.current.selected = selected; if (selected) stage.current.lookAt(selected); } }, [selected]);

  // Only what is new gets a bubble. After a jump the stage starts quiet.
  useEffect(() => {
    const newest = events.at(-1)?.id ?? 0, before = last.current;
    last.current = newest;
    if (before === null || newest <= before) { if (before !== null && newest < before) setBubbles([]); return; }
    const fresh = events.filter((e) => e.id > before);
    if (fresh.length > 60) return;
    const now = Date.now();
    for (const e of fresh) if ((e.kind === 'speech' || e.kind === 'fight') && e.actorId) stage.current?.approach(e.actorId, e.targetId);
    for (const e of fresh) { const p = e.kind === 'action' && e.actorId ? world.people.find((x) => x.id === e.actorId) : undefined; if (p && p.placeId === e.placeId) { const trip = enters(e.text, world.places.filter((o) => o.id !== p.placeId).map((o) => o.name)).at(-1); if (trip) stage.current?.visit(p.id, trip.name); } }
    const say = fresh.filter((e) => (e.kind === 'speech' || e.kind === 'fight') && e.actorId).map((e) => ({ id: e.id, actor: e.actorId!, text: e.text, kind: e.quiet ? 'quiet' : e.kind, until: now + 2600 + Math.min(6000, e.text.length * 45) }));
    if (say.length) setBubbles((b) => [...b.filter((x) => x.until > now && !say.some((y) => y.actor === x.actor)), ...say.filter((x, i) => !say.slice(i + 1).some((y) => y.actor === x.actor))].slice(-4));
  }, [events]);
  useEffect(() => { if (!bubbles.length) return; const t = setTimeout(() => setBubbles((b) => b.filter((x) => x.until > Date.now())), Math.max(50, Math.min(...bubbles.map((b) => b.until)) - Date.now())); return () => clearTimeout(t); }, [bubbles]);

  const tag = (id: string) => (el: HTMLElement | null) => { if (el) tags.current.set(id, el); else tags.current.delete(id); };
  return (
    <div className="stage" ref={host}>
      {failed && <p className="stage-off">{t.stage.noWebgl}</p>}
      {labels && !failed && <div className="tags">
        {world.places.map((p) => <span key={p.id} ref={tag(p.id)} className="tag">{onDoor ? <button type="button" className="place-name" title={p.locked ? t.lock.locked : t.lock.hint} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(), h = host.current!.getBoundingClientRect(); onDoor({ places: [p.id] }, { x: r.left + r.width / 2 - h.left, y: r.bottom - h.top }); }}>{p.locked && <Lock size={12} aria-label={t.lock.locked} />}{p.name}</button> : <i className="place-name" title={p.locked ? t.lock.locked : undefined}>{p.locked && <Lock size={12} aria-label={t.lock.locked} />}{p.name}</i>}</span>)}
        {world.people.map((p) => { const b = bubbles.find((x) => x.actor === p.id); return (
          <span key={p.id} ref={tag(p.id)} className="tag" style={{ '--c': personColor(p.color), zIndex: b ? 5 : p.id === selected ? 4 : 2 } as React.CSSProperties}>
            {b && <q key={b.id} className={`bubble ${b.kind}`}>{b.kind === 'fight' ? t.stage.attacks : b.text.length > 150 ? `${b.text.slice(0, 147)} …` : b.text}</q>}
            <button type="button" tabIndex={interactive ? 0 : -1} className={`name${p.alive ? '' : ' dead'}${p.id === selected ? ' on' : ''}${thinking.includes(p.id) ? ' thinking' : ''}`} onClick={() => onSelect?.(p.id === selected ? null : p.id)}>{p.name}</button>
          </span>); })}
      </div>}
    </div>
  );
}
