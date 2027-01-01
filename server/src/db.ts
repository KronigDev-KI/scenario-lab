import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { config } from './config.ts';
import { apply, diff, type Patch } from './delta.ts';
import { furnish, layout } from './map.ts';
import type { Chapter } from './mind.ts';
import type { World, WorldEvent } from './world.ts';

export type Run = { id: number; title: string; createdAt: string; updatedAt: string; step: number; t: number; startMinute: number; parentId: number | null; parentStep: number | null; people: number; alive: number; /** Goes on by itself after a restart of the server. */ resume: boolean };
export type StoredEvent = WorldEvent & { id: number; step: number };
export type StoredChapter = Chapter & { id: number; t0: number; t1: number; step: number };
const KEYFRAME = 40;

export class Store {
  readonly pg: PGlite;
  constructor(pg: PGlite) { this.pg = pg; }

  static async open(dir: string | null = path.join(config.dataDir, 'pg')) {
    if (dir) mkdirSync(dir, { recursive: true });
    return Store.prepare(dir ? new PGlite(dir) : new PGlite());
  }
  /** Brings a database of any earlier version up to this one. */
  static async prepare(pg: PGlite) {
    await pg.exec(`
      create table if not exists drafts (id serial primary key, idea text not null, draft jsonb not null, updated_at timestamptz not null default now());
      create table if not exists runs (id serial primary key, title text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
        step int not null default 0, t int not null default 0, start_minute int not null, people int not null, alive int not null, parent_id int references runs(id) on delete set null, parent_step int);
      create table if not exists steps (run_id int not null references runs(id) on delete cascade, n int not null, t int not null, patch jsonb, state jsonb, primary key (run_id, n));
      create table if not exists events (id serial primary key, run_id int not null references runs(id) on delete cascade, step int not null, t int not null, kind text not null,
        place_id text, actor_id text, target_id text, text text not null, weight int not null, quiet boolean not null default false, delta int);
      create index if not exists events_run on events (run_id, id);
      create index if not exists events_step on events (run_id, step);
      create table if not exists chapters (id serial primary key, run_id int not null references runs(id) on delete cascade, step int not null, t0 int not null, t1 int not null,
        title text not null, text text not null, tension int not null, turning text not null);
      create table if not exists format (version int not null);
      alter table runs add column if not exists model_url text;`);
    // Before 0.3 nobody noted which worlds were running. Those that took a step just before the update were.
    const noted = (await pg.query(`select 1 from information_schema.columns where table_name = 'runs' and column_name = 'running'`)).rows.length > 0;
    await pg.exec(`
      alter table runs add column if not exists running boolean not null default false;
      alter table runs add column if not exists stop_at int;
      alter table runs add column if not exists resume boolean not null default true;`);
    if (!noted) await pg.exec(`update runs set running = true where alive > 0 and step > 0 and updated_at > now() - interval '15 minutes'`);
    const store = new Store(pg);
    await store.upgrade();
    return store;
  }

  /** Version 2 lays places out along their ways and shows what their descriptions name. Older worlds get the same, at every step. */
  private async upgrade() {
    if ((await this.rows<{ version: number }>('select version from format'))[0]) return;
    await this.pg.transaction(async (tx) => {
      for (const { id, draft } of (await tx.query<{ id: number; draft: { places: World['places'] } }>('select id, draft from drafts')).rows) {
        for (const p of draft.places) p.props = furnish(p.props, p.description, p.indoor);
        await tx.query('update drafts set draft = $2 where id = $1', [id, JSON.stringify(draft)]);
      }
      for (const { id } of (await tx.query<{ id: number }>('select id from runs')).rows) {
        const steps = (await tx.query<{ n: number; patch: Patch | null; state: World | null }>('select n, patch, state from steps where run_id = $1 order by n', [id])).rows, states: World[] = [];
        for (const s of steps) states.push(states.length ? apply(states.at(-1), s.patch) as World : s.state!);
        // A place keeps one position for the whole story, so the map is made from every place there ever was.
        const map = new Map<string, World['places'][number]>();
        for (const s of states) for (const p of s.places) map.set(p.id, structuredClone(p));
        layout([...map.values()]);
        const moved = (w: World): World => ({ ...w, places: w.places.map((p) => { const { x, y } = map.get(p.id)!; return { ...p, x, y, props: furnish(p.props, p.description, p.indoor) }; }) });
        let before: World | null = null;
        for (const [i, s] of steps.entries()) {
          const after = moved(states[i]!);
          await tx.query('update steps set patch = $3, state = $4 where run_id = $1 and n = $2', [id, s.n, s.patch && before ? JSON.stringify(diff(before, after)) : s.patch && JSON.stringify(s.patch), s.state && JSON.stringify(after)]);
          before = after;
        }
      }
      await tx.query('insert into format values (2)');
    });
  }
  private async rows<T>(sql: string, params: unknown[] = []) { return (await this.pg.query<T>(sql, params)).rows; }

  saveDraft = async (idea: string, draft: unknown) => (await this.rows<{ id: number }>('insert into drafts (idea, draft) values ($1, $2) returning id', [idea, JSON.stringify(draft)]))[0]!.id;
  updateDraft = (id: number, draft: unknown) => this.rows('update drafts set draft = $2, updated_at = now() where id = $1', [id, JSON.stringify(draft)]);
  drafts = () => this.rows<{ id: number; idea: string; title: string; people: number }>(`select id, idea, draft->>'title' as title, jsonb_array_length(draft->'people') as people from drafts order by updated_at desc limit 60`);
  draft = async (id: number) => (await this.rows<{ id: number; idea: string; draft: unknown }>('select id, idea, draft from drafts where id = $1', [id]))[0];
  deleteDraft = (id: number) => this.rows('delete from drafts where id = $1', [id]);

  private static cols = `id, title, created_at as "createdAt", updated_at as "updatedAt", step, t, start_minute as "startMinute", people, alive, parent_id as "parentId", parent_step as "parentStep", resume`;
  runs = () => this.rows<Run>(`select ${Store.cols} from runs order by updated_at desc`);
  run = async (id: number) => (await this.rows<Run>(`select ${Store.cols} from runs where id = $1`, [id]))[0];
  rename = (id: number, title: string) => this.rows('update runs set title = $2 where id = $1', [id, title]);
  deleteRun = (id: number) => this.rows('delete from runs where id = $1', [id]);

  /** The address of a model server can hold a secret, so it stays out of every list and every export. */
  modelUrl = async (id: number) => (await this.rows<{ url: string | null }>('select model_url as url from runs where id = $1', [id]))[0]?.url ?? null;
  setModelUrl = (id: number, url: string | null) => this.rows('update runs set model_url = $2 where id = $1', [id, url]);

  /** Whether a world lives right now, and until when. Written down at once, so it survives a crash. */
  setRunning = (id: number, running: boolean, stopAt: number | null) => this.rows('update runs set running = $2, stop_at = $3 where id = $1', [id, running, stopAt]);
  setResume = (id: number, on: boolean) => this.rows('update runs set resume = $2 where id = $1', [id, on]);
  /** The worlds that lived when the server went down. */
  interrupted = async () => {
    // Whoever stays still now does not start at some later restart either.
    await this.rows('update runs set running = false, stop_at = null where running and not resume');
    return this.rows<{ id: number; stopAt: number | null }>('select id, stop_at as "stopAt" from runs where running order by id');
  };

  async createRun(title: string, w: World, modelUrl: string | null = null) {
    const id = (await this.rows<{ id: number }>('insert into runs (title, start_minute, people, alive, t, model_url) values ($1,$2,$3,$3,$4,$5) returning id', [title, w.startMinute, w.people.length, w.t, modelUrl]))[0]!.id;
    await this.rows('insert into steps (run_id, n, t, state) values ($1, 0, $2, $3)', [id, w.t, JSON.stringify(w)]);
    return id;
  }

  /** Store one step: the change since the last one, and what happened. */
  async append(runId: number, n: number, before: World, after: World, events: WorldEvent[]): Promise<{ patch: Patch | null; events: StoredEvent[] }> {
    const patch = diff(before, after);
    return this.pg.transaction(async (tx) => {
      await tx.query('insert into steps (run_id, n, t, patch, state) values ($1,$2,$3,$4,$5)', [runId, n, after.t, JSON.stringify(patch), n % KEYFRAME === 0 ? JSON.stringify(after) : null]);
      const stored: StoredEvent[] = [];
      for (const e of events) {
        const r = await tx.query<{ id: number }>('insert into events (run_id, step, t, kind, place_id, actor_id, target_id, text, weight, quiet, delta) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id',
          [runId, n, e.t, e.kind, e.placeId, e.actorId, e.targetId, e.text, e.weight, e.quiet ?? false, e.delta ?? null]);
        stored.push({ ...e, id: r.rows[0]!.id, step: n });
      }
      await tx.query('update runs set step = $2, t = $3, people = $4, alive = $5, updated_at = now() where id = $1', [runId, n, after.t, after.people.length, after.people.filter((p) => p.alive).length]);
      return { patch, events: stored };
    });
  }

  async stateAt(runId: number, n: number): Promise<World | null> {
    const key = (await this.rows<{ n: number; state: World }>('select n, state from steps where run_id = $1 and n <= $2 and state is not null order by n desc limit 1', [runId, n]))[0];
    if (!key) return null;
    let state: unknown = key.state;
    for (const s of await this.rows<{ patch: Patch | null }>('select patch from steps where run_id = $1 and n > $2 and n <= $3 order by n', [runId, key.n, n])) state = apply(state, s.patch);
    return state as World;
  }

  private static ev = `id, step, t, kind, place_id as "placeId", actor_id as "actorId", target_id as "targetId", text, weight, quiet, delta`;
  /** Events up to a step, newest last. `before` pages backwards by event id. */
  async events(runId: number, o: { step: number; before?: number; limit?: number; person?: string; minWeight?: number }) {
    const p: unknown[] = [runId, o.step, Math.min(o.limit ?? 200, 1000)];
    let where = 'run_id = $1 and step <= $2';
    if (o.before) { p.push(o.before); where += ` and id < $${p.length}`; }
    if (o.person) { p.push(o.person); where += ` and (actor_id = $${p.length} or target_id = $${p.length})`; }
    if (o.minWeight) { p.push(o.minWeight); where += ` and weight >= $${p.length}`; }
    return (await this.rows<StoredEvent>(`select ${Store.ev} from events where ${where} order by id desc limit $3`, p)).reverse();
  }
  /**
   * What the timeline shows: everything the user changed, however long ago and however small, and the big moments of the last while.
   * Before 0.4 a feeling the user had set was a `relation` event like any other, but the only one of its step, and a death they had wished for only had its cause.
   */
  async marks(runId: number, step: number): Promise<StoredEvent[]> {
    const all = await this.rows<StoredEvent>(`select * from ((select ${Store.ev} from events e where run_id = $1 and step <= $2 and (kind = 'god' or (kind = 'relation' and not exists (select 1 from events o where o.run_id = $1 and o.step = e.step and o.id <> e.id)) or (kind = 'death' and text ~ 'plötzlicher Tod|sudden death'))) union (select ${Store.ev} from events where run_id = $1 and step <= $2 and kind not in ('god', 'relation') and weight >= 2 order by id desc limit 1000)) m order by id`, [runId, step]);
    const mine = new Set(all.filter((m) => m.kind === 'god').map((m) => m.step));
    return all.flatMap((m) => (m.kind === 'death' && !mine.has(m.step) && /plötzlicher Tod|sudden death/.test(m.text) ? [m, { ...m, kind: 'god' as const }] : [m]));
  }
  between = (runId: number, t0: number, t1: number) => this.rows<StoredEvent>(`select ${Store.ev} from events where run_id = $1 and t > $2 and t <= $3 and kind <> 'thought' order by id`, [runId, t0, t1]);
  index = async (runId: number) => (await this.rows<{ t: number }>('select t from steps where run_id = $1 order by n', [runId])).map((r) => r.t);
  steps = (runId: number, from: number, to: number) => this.rows<{ n: number; t: number; patch: Patch | null }>('select n, t, patch from steps where run_id = $1 and n >= $2 and n <= $3 order by n', [runId, from, to]);
  stepEvents = (runId: number, from: number, to: number) => this.rows<StoredEvent>(`select ${Store.ev} from events where run_id = $1 and step >= $2 and step <= $3 order by id`, [runId, from, to]);

  chapters = (runId: number) => this.rows<StoredChapter>('select id, step, t0, t1, title, text, tension, turning from chapters where run_id = $1 order by t0', [runId]);
  addChapter = async (runId: number, step: number, t0: number, t1: number, c: Chapter) =>
    (await this.rows<{ id: number }>('insert into chapters (run_id, step, t0, t1, title, text, tension, turning) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id', [runId, step, t0, t1, c.title, c.text, c.tension, c.turning]))[0]!.id;

  /** A new run that shares everything up to a step and goes its own way from there. */
  async branch(runId: number, n: number, title: string) {
    const state = await this.stateAt(runId, n);
    if (!state) return null;
    return this.pg.transaction(async (tx) => {
      const id = (await tx.query<{ id: number }>('insert into runs (title, start_minute, people, alive, step, t, parent_id, parent_step, model_url, resume) select $1,$2,$3,$4,$5,$6,$7,$5, model_url, resume from runs where id = $7 returning id',
        [title, state.startMinute, state.people.length, state.people.filter((p) => p.alive).length, n, state.t, runId])).rows[0]!.id;
      await tx.query('insert into steps select $1, n, t, patch, state from steps where run_id = $2 and n <= $3', [id, runId, n]);
      await tx.query('insert into events (run_id, step, t, kind, place_id, actor_id, target_id, text, weight, quiet, delta) select $1, step, t, kind, place_id, actor_id, target_id, text, weight, quiet, delta from events where run_id = $2 and step <= $3 order by id', [id, runId, n]);
      await tx.query('insert into chapters (run_id, step, t0, t1, title, text, tension, turning) select $1, step, t0, t1, title, text, tension, turning from chapters where run_id = $2 and step <= $3 order by id', [id, runId, n]);
      return id;
    });
  }
}
