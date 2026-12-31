import { clockOf, dayOf, type World } from '../../../server/src/world.ts';
import { useT } from '../i18n/index.tsx';
import type { RunStore } from './useRun.ts';

export function Chronicle({ run }: { run: RunStore }) {
  const t = useT(), w = run.look!.state, now = w.t;
  if (!run.chapters.length) return <p className="empty">{t.chronicle.empty}</p>;
  return <div className="chronicle">{[...run.chapters].reverse().map((c) => (
    <article key={c.id} className={now >= c.t0 && now <= c.t1 ? 'here' : ''}>
      <button type="button" className="time" onClick={() => void run.goto(c.step)}><b>{t.moment(dayOf(w, c.t0), clockOf(w, c.t0))}</b> {t.chronicle.until(clockOf(w, c.t1))}</button>
      <h3>{c.title.replace(/\.$/, '')}</h3><p>{c.text}</p>{c.turning && <p className="turn">{t.chronicle.turning(c.turning)}</p>}
    </article>))}</div>;
}
