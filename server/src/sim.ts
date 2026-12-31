/** The loop that lets a world live. Only a run's own queue may change its world. */
import { EventEmitter } from 'node:events';
import { canTalk, minStay, perform } from './actions.ts';
import type { Store, StoredChapter, StoredEvent } from './db.ts';
import type { Patch } from './delta.ts';
import { type ErrorInfo, errorInfo } from './errors.ts';
import { texts } from './i18n/index.ts';
import { askFor, LlmError, ModelGone } from './llm.ts';
import * as model from './mind.ts';
import { type World, type WorldEvent, advance, dayOf, living, person } from './world.ts';

export type Status = { running: boolean; error: ErrorInfo | null; /** It tries again on its own. */ retrying?: boolean; stopAt: number | null; thinking: string[] };
export type Message = { type: 'step'; n: number; t: number; patch: Patch | null; events: StoredEvent[] } | { type: 'chapter'; chapter: StoredChapter } | { type: 'status'; status: Status };
export type Brain = Pick<typeof model, 'decide' | 'judge' | 'happen' | 'direct' | 'reflect' | 'narrate'>;

export class Sim extends EventEmitter<{ message: [Message] }> {
  readonly id: number;
  world: World;
  step: number;
  /** The model server of this world alone. Without one it uses the shared server. */
  modelUrl: string | null;
  status: Status = { running: false, error: null, stopAt: null, thinking: [] };
  private readonly store: Store;
  private readonly brain: Brain;
  private saved: World;
  private queue: Promise<unknown> = Promise.resolve();
  private abort = new AbortController();
  private readonly closing = new AbortController();
  private side = new Set<Promise<unknown>>();
  private chapterBusy = false;

  constructor(store: Store, id: number, world: World, step: number, brain: Brain = model, modelUrl: string | null = null) {
    super(); this.setMaxListeners(50);
    this.store = store; this.id = id; this.world = world; this.step = step; this.saved = structuredClone(world); this.brain = brain; this.modelUrl = modelUrl;
  }

  private setStatus(s: Partial<Status>) { this.status = { ...this.status, ...s }; this.emit('message', { type: 'status', status: this.status }); }

  private async commit(events: WorldEvent[]) {
    const n = this.step + 1;
    const r = await this.store.append(this.id, n, this.saved, this.world, events);
    this.step = n; this.saved = structuredClone(this.world);
    this.emit('message', { type: 'step', n, t: this.world.t, patch: r.patch, events: r.events });
  }

  /** Run one change after the other, so an intervention never collides with a turn. */
  change<T>(fn: (w: World, signal: AbortSignal) => Promise<{ events: WorldEvent[]; result?: T }>, signal = this.abort.signal): Promise<T | undefined> {
    const next = this.queue.then(async () => {
      const r = await askFor(this.id, this.modelUrl, () => fn(this.world, signal));
      await this.commit(r.events);
      return r.result;
    }).catch((e) => { const { lastChapterAt } = this.world; this.world = structuredClone(this.saved); this.world.lastChapterAt = lastChapterAt; throw e; });
    this.queue = next.catch(() => undefined);
    return next;
  }

  start(stopAt: number | null = null) {
    if (this.status.running) { this.setStatus({ stopAt }); return; }
    this.setStatus({ running: true, error: null, stopAt });
    void this.loop();
  }

  /** Ends what is being thought right now. What comes afterwards gets a fresh signal, so a world that stands still can be changed too. */
  private halt() { this.abort.abort(); this.abort = new AbortController(); }
  async pause() {
    this.setStatus({ running: false, thinking: [] });
    this.halt();
    await this.queue; await Promise.allSettled([...this.side]);
  }
  /** Like a pause, but a chapter in the making is given up as well. The next start writes it again from the stored events. */
  async close() { this.closing.abort(); await this.pause(); }

  /** Another model server for this world, from the next question on. */
  async useModel(url: string | null) {
    this.modelUrl = url;
    if (!this.status.running) return;
    this.halt();
    const { signal } = this.abort;
    await this.queue;
    if (this.status.running && signal === this.abort.signal) { this.setStatus({ error: null, retrying: false }); void this.loop(); }
  }

  private async loop() {
    let failures = 0;
    const signal = this.abort.signal;
    while (this.status.running && !signal.aborted) {
      const w = this.world, end = w.rules.endDay;
      if (!living(w).length) { this.setStatus({ running: false, error: null }); void this.chapter(true); break; }
      if ((this.status.stopAt !== null && w.t >= this.status.stopAt) || (end !== null && dayOf(w, w.t) > end)) { this.setStatus({ running: false, stopAt: null }); void this.chapter(true); break; }
      try {
        await this.change((world, s) => this.turn(world, s), signal);
        failures = 0;
        if (this.status.error) this.setStatus({ error: null });
        this.maybeChapter();
      } catch (e) {
        if (signal.aborted) break;
        if (e instanceof ModelGone) { this.setStatus({ running: false, thinking: [], error: e.info, retrying: false }); this.halt(); break; }
        failures++;
        console.error(`run ${this.id}:`, (e as Error).message);
        if (failures > 40) { this.setStatus({ running: false, error: errorInfo(e), retrying: false, thinking: [] }); break; }
        this.setStatus({ error: errorInfo(e), retrying: true, thinking: [] });
        await new Promise((r) => { const t = setTimeout(r, Math.min(60_000, 3000 * failures)); signal.addEventListener('abort', () => { clearTimeout(t); r(null); }, { once: true }); });
      }
    }
  }

  /** Everybody whose moment has come. In a conversation one person speaks at a time, the others may act meanwhile. */
  private due(w: World) {
    const line = living(w).sort((a, b) => a.nextAt - b.nextAt);
    const first = line[0]!, until = Math.max(first.nextAt, w.t) + Math.ceil(minStay(w) / 3);
    const speaking = new Set<string>(), out: { id: string; mute: boolean }[] = [];
    for (const p of line) {
      if (p.nextAt > until || out.length >= 6) break;
      const mute = canTalk(w, p) && speaking.has(p.placeId);
      if (!mute) speaking.add(p.placeId);
      out.push({ id: p.id, mute });
    }
    return { at: Math.max(first.nextAt, w.t), who: out };
  }

  private async turn(w: World, signal: AbortSignal): Promise<{ events: WorldEvent[] }> {
    const events: WorldEvent[] = [];
    const { at, who } = this.due(w);
    events.push(...advance(w, at));
    if (w.rules.director) {
      const gap = w.rules.director === 2 ? 360 : 1080;
      if (w.t - w.lastDirectorAt >= gap) {
        w.lastDirectorAt = w.t;
        const recent = (await this.store.events(this.id, { step: this.step, limit: 25, minWeight: 1 })).map((e) => e.text);
        return { events: [...events, ...await this.brain.direct(w, recent, signal)] };
      }
    }
    const active = who.filter((x) => person(w, x.id)?.alive);
    this.setStatus({ thinking: active.map((x) => x.id) });
    const picks = await Promise.all(active.map(async (x) => {
      const p = person(w, x.id)!;
      if (p.sleeping) return null;
      try { return await this.brain.decide(w, p, signal, x.mute); }
      catch (e) { if (e instanceof LlmError && !e.outage) return null; throw e; }
    }));
    const free: Promise<WorldEvent[]>[] = [];
    for (const [i, x] of active.entries()) {
      const p = person(w, x.id)!, move = picks[i];
      if (!p.alive) continue;
      if (p.sleeping) { p.sleeping = false; p.doing = texts(w.language).doing.wakingUp; p.nextAt = w.t + 2; continue; }
      if (!move) { p.nextAt = w.t + minStay(w); continue; }
      p.nextAt = Number.MAX_SAFE_INTEGER;
      const r = perform(w, p, move);
      events.push(...r.events);
      if (!p.alive) continue;
      p.nextAt = Math.min(p.nextAt, w.t + Math.max(1, r.minutes));
      if (r.free) free.push(this.brain.judge(w, p, r.free, signal));
      if (p.sleeping) await this.brain.reflect(w, p, signal).catch((e) => { if (signal.aborted) throw e; });
    }
    for (const e of await Promise.all(free)) events.push(...e);
    this.setStatus({ thinking: [] });
    return { events };
  }

  private maybeChapter() { if (this.world.t - this.world.lastChapterAt >= ({ detailed: 120, normal: 300, fast: 480 })[this.world.rules.pace]) void this.chapter(false); }

  /** Written beside the simulation, so nobody has to wait for it. */
  private chapter(force: boolean) {
    if (this.chapterBusy) return;
    const w = this.saved, t1 = w.t, step = this.step;
    this.chapterBusy = true;
    const job = (async () => {
      // The stored chapters are the truth: the note in the world is lost when a run stops before its next step.
      const chapters = await this.store.chapters(this.id), t0 = Math.max(0, ...chapters.map((c) => c.t1));
      if (t1 - t0 < (force ? 10 : 60)) { this.world.lastChapterAt = t0; return; }
      const list = (await this.store.between(this.id, t0 === 0 ? -1 : t0, t1));
      const pick = list.length > 130 ? list.filter((e, i) => e.weight > 0 || i % Math.ceil(list.length / 90) === 0).slice(-150) : list;
      const before = chapters.slice(-2).map((c) => `${c.title}: ${c.text}`).join(' ');
      const c = await askFor(this.id, this.modelUrl, () => this.brain.narrate(w, pick, before, this.closing.signal));
      this.world.lastChapterAt = Math.max(this.world.lastChapterAt, t1);
      const id = await this.store.addChapter(this.id, step, t0, t1, c);
      this.emit('message', { type: 'chapter', chapter: { ...c, id, step, t0, t1 } });
    })().catch((e) => { if (!this.closing.signal.aborted) console.error(`chapter ${this.id}:`, (e as Error).message); }).finally(() => { this.chapterBusy = false; this.side.delete(job); });
    this.side.add(job);
  }
}
