/** The loop that lets a world live. Only a run's own queue may change its world. */
import { EventEmitter } from 'node:events';
import { canTalk, entered, loosened, minStay, perform } from './actions.ts';
import { discover, rouse } from './body.ts';
import type { Store, StoredChapter, StoredEvent } from './db.ts';
import type { Patch } from './delta.ts';
import { type ErrorInfo, errorInfo } from './errors.ts';
import { texts } from './i18n/index.ts';
import { askFor, LlmError, ModelGone } from './llm.ts';
import * as model from './mind.ts';
import { type Trap, type World, type WorldEvent, advance, dayOf, living, person, remember } from './world.ts';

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
  /** When somebody last wanted this world to live. */
  private since = 0;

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
  change<T>(fn: (w: World, signal: AbortSignal) => Promise<{ events: WorldEvent[]; result?: T }>, signal = this.abort.signal, since = Date.now()): Promise<T | undefined> {
    const next = this.queue.then(async () => {
      const r = await askFor(this.id, this.modelUrl, () => fn(this.world, signal), since);
      await this.commit(r.events);
      return r.result;
    }).catch((e) => { const { lastChapterAt } = this.world; this.world = structuredClone(this.saved); this.world.lastChapterAt = lastChapterAt; throw e; });
    this.queue = next.catch(() => undefined);
    return next;
  }

  /** Notes whether this world lives. After a restart the server goes by this, so shutting it down does not change it. */
  private note(running: boolean, stopAt: number | null = null) { return this.store.setRunning(this.id, running, stopAt).catch((e) => console.error(`run ${this.id}:`, (e as Error).message)); }

  /** `alone`: after a restart, without anybody asking for it. */
  start(stopAt: number | null = null, alone = false) {
    this.since = alone ? 0 : Date.now();
    const noted = this.note(true, stopAt);
    if (this.status.running) this.setStatus({ stopAt }); else { this.setStatus({ running: true, error: null, stopAt }); void this.loop(); }
    return noted;
  }

  /** Ends what is being thought right now. What comes afterwards gets a fresh signal, so a world that stands still can be changed too. */
  private halt() { this.abort.abort(); this.abort = new AbortController(); }
  private async still() {
    this.setStatus({ running: false, thinking: [] });
    this.halt();
    await this.queue; await Promise.allSettled([...this.side]);
  }
  async pause() { const noted = this.note(false); await this.still(); await noted; }
  /** The server goes down. A chapter in the making is given up, the next start writes it again from the stored events. */
  async close() { this.closing.abort(); await this.still(); }

  /** Another model server for this world, from the next question on. */
  async useModel(url: string | null) {
    this.modelUrl = url; this.since = Date.now();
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
      if (!living(w).length) { this.end(null); break; }
      if ((this.status.stopAt !== null && w.t >= this.status.stopAt) || (end !== null && dayOf(w, w.t) > end)) { this.end(null); break; }
      try {
        await this.change((world, s) => this.turn(world, s), signal, this.since);
        failures = 0;
        if (this.status.error) this.setStatus({ error: null });
        this.maybeChapter();
      } catch (e) {
        if (signal.aborted) break;
        if (e instanceof ModelGone) { void this.note(false); this.setStatus({ running: false, thinking: [], error: e.info, retrying: false }); this.halt(); break; }
        // A model that is not there yet is waited for as long as it takes.
        failures = e instanceof LlmError && e.outage ? Math.min(failures + 1, 20) : failures + 1;
        console.error(`run ${this.id}:`, (e as Error).message);
        if (failures > 40) { void this.note(false); this.setStatus({ running: false, error: errorInfo(e), retrying: false, thinking: [] }); break; }
        this.setStatus({ error: errorInfo(e), retrying: true, thinking: [] });
        await new Promise((r) => { const t = setTimeout(r, Math.min(60_000, 3000 * failures)); signal.addEventListener('abort', () => { clearTimeout(t); r(null); }, { once: true }); });
      }
    }
  }

  private end(error: ErrorInfo | null) { void this.note(false); this.setStatus({ running: false, error, stopAt: null }); void this.chapter(true); }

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

  /**
   * All acts of one moment. They are judged side by side, and made true one after the other. Where an earlier act changed what a
   * verdict rests on, it is judged again: nobody acts after their death, and two acts never contradict each other.
   */
  private async acts(w: World, list: model.Act[], signal: AbortSignal): Promise<WorldEvent[]> {
    const events: WorldEvent[] = [], next: model.Act[] = [], able = (a: model.Act) => { const p = a.trap ? null : person(w, a.by); return !!a.trap || (!!p?.alive && !((p.out ?? 0) > w.t)); };
    const ready = list.filter(able), verdicts = await Promise.all(ready.map((a) => this.brain.judge(w, a, signal))), was = ready.map((a, i) => model.basis(w, a, verdicts[i]!));
    for (const [i, a] of ready.entries()) {
      if (!able(a)) continue;
      // Somebody who was moved or bound in the meantime no longer does what they set out to do.
      const p = a.trap ? null : person(w, a.by); if (p && p.placeId !== a.placeId) continue;
      const were = new Map(living(w).map((o) => [o, o.placeId]));
      events.push(...model.enact(w, a, model.basis(w, a, verdicts[i]!) === was[i] ? verdicts[i]! : await this.brain.judge(w, a, signal)));
      const came = living(w).filter((o) => were.has(o) && were.get(o) !== o.placeId).flatMap((o) => entered(w, o));
      next.push(...[...loosened(w, p ?? null), ...came].map((t) => this.goesOff(w, t)));
    }
    return next.length ? [...events, ...await this.acts(w, next, signal)] : events;
  }
  private goesOff = (w: World, t: Trap): model.Act => ({ by: t.by, placeId: t.placeId, what: texts(w.language).goesOff(t.what), minutes: 1, trap: t });

  private async turn(w: World, signal: AbortSignal): Promise<{ events: WorldEvent[] }> {
    const events: WorldEvent[] = [];
    const { at, who } = this.due(w), next = Math.min(Infinity, ...(w.traps ?? []).map((t) => t.at ?? Infinity));
    if (next <= at) { // A fuse has burnt down.
      events.push(...advance(w, Math.max(next, w.t)));
      const due = w.traps!.filter((t) => t.at !== undefined && t.at <= w.t);
      w.traps = w.traps!.filter((t) => !due.includes(t));
      events.push(...await this.acts(w, due.map((t) => this.goesOff(w, t)), signal));
      return { events: [...events, ...discover(w)] };
    }
    events.push(...advance(w, at), ...discover(w));
    if (w.rules.director) {
      const gap = w.rules.director === 2 ? 360 : 1080;
      if (w.t - w.lastDirectorAt >= gap) {
        w.lastDirectorAt = w.t;
        const recent = (await this.store.events(this.id, { step: this.step, limit: 25, minWeight: 1 })).map((e) => e.text);
        events.push(...await this.brain.direct(w, recent, signal)); loosened(w, null);
        return { events };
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
    const free: model.Act[] = [];
    // Everybody chose at the same time. If something happens to somebody before their move counts, they still react to it soon.
    for (const x of active) { const p = person(w, x.id)!; if (!p.sleeping) p.nextAt = Number.MAX_SAFE_INTEGER; }
    for (const [i, x] of active.entries()) {
      const p = person(w, x.id)!, move = picks[i];
      if (!p.alive) continue;
      if (p.sleeping) {
        const out = p.out !== undefined, { doing, memory, event } = texts(w.language);
        if (!rouse(w, p)) { p.nextAt = p.out!; continue; }
        if (out) { remember(p, w.t, memory.cameTo, 3); events.push({ t: w.t, kind: 'action', placeId: p.placeId, actorId: p.id, targetId: null, text: event.comesTo(p.name), weight: 1 }); }
        p.doing = doing.wakingUp; p.nextAt = w.t + 2; continue;
      }
      if (!move) { p.nextAt = Math.min(p.nextAt, w.t + minStay(w)); continue; }
      const r = perform(w, p, move);
      events.push(...r.events);
      if (!p.alive) continue;
      p.nextAt = Math.min(p.nextAt, w.t + Math.max(1, r.minutes));
      if (r.free) free.push({ by: p.id, placeId: p.placeId, what: r.free, minutes: r.minutes, ...(move.would_hurt === 'no' && { gentle: true }) });
      for (const t of [...r.traps ?? [], ...loosened(w, p)]) free.push(this.goesOff(w, t));
      if (p.sleeping) await this.brain.reflect(w, p, signal).catch((e) => { if (signal.aborted) throw e; });
    }
    events.push(...await this.acts(w, free, signal), ...discover(w));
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
      const c = await askFor(this.id, this.modelUrl, () => this.brain.narrate(w, pick, before, this.closing.signal), this.since);
      this.world.lastChapterAt = Math.max(this.world.lastChapterAt, t1);
      const id = await this.store.addChapter(this.id, step, t0, t1, c);
      this.emit('message', { type: 'chapter', chapter: { ...c, id, step, t0, t1 } });
    })().catch((e) => { if (!this.closing.signal.aborted) console.error(`chapter ${this.id}:`, (e as Error).message); }).finally(() => { this.chapterBusy = false; this.side.delete(job); });
    this.side.add(job);
  }
}
