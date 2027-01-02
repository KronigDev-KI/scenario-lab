import { createReadStream, existsSync } from 'node:fs';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { z } from 'zod';
import { Auth } from './auth.ts';
import { build, DraftSchema, ModelUrl } from './build.ts';
import { config, root } from './config.ts';
import type { Store } from './db.ts';
import { errorInfo, UserError } from './errors.ts';
import { exportName, exportWorld } from './export.ts';
import { Intervention, intervene } from './god.ts';
import { LANGUAGES } from './i18n/index.ts';
import { serverAt } from './llm.ts';
import { LONGEST } from './jump.ts';
import * as mind from './mind.ts';
import { improper } from './minors.ts';
import { type Message, Sim } from './sim.ts';
import { translate } from './tongue.ts';
import { languageOf } from './words.ts';

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json' };

/** What a draft or a command has wrong, as an error the interface can put into words. */
const PLAIN = ['minors', 'family', 'duplicate', 'nobody_left'];
const checked = <T>(schema: z.ZodType<T>, raw: unknown): T => {
  const r = schema.safeParse(raw); if (r.success) return r.data;
  for (const code of PLAIN) { const i = r.error.issues.find((x) => x.code === 'custom' && x.message === code); if (i) throw new UserError(code, (i as { params?: Record<string, string> }).params); }
  throw new UserError('invalid', { detail: r.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
};

export function createApp(store: Store, dataDir = config.dataDir) {
  const auth = new Auth(dataDir);
  const sims = new Map<number, Promise<Sim>>();
  const sim = (id: number) => {
    let s = sims.get(id);
    if (!s) {
      s = (async () => {
        const run = await store.run(id), world = run && await store.stateAt(id, run.step);
        if (!run || !world) throw new UserError('no_run');
        return new Sim(store, id, world, run.step, undefined, await store.modelUrl(id));
      })();
      s.catch(() => sims.delete(id));
      sims.set(id, s);
    }
    return s;
  };

  const body = async <T>(req: IncomingMessage, schema: z.ZodType<T>): Promise<T> => {
    // A JSON type forces a browser to ask first, so other web pages cannot send commands here.
    if (!req.headers['content-type']?.startsWith('application/json')) throw new UserError('bad_request');
    let t = '';
    for await (const c of req) { t += c; if (t.length > 2_000_000) throw new UserError('too_large'); }
    let raw: unknown;
    try { raw = JSON.parse(t || '{}'); } catch { throw new UserError('bad_request'); }
    return checked(schema, raw);
  };

  async function api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<unknown> {
    const parts = url.pathname.split('/').slice(2), [area, rawId, act] = parts, id = Number(rawId), method = req.method ?? 'GET';
    const num = (k: string) => (url.searchParams.has(k) ? Number(url.searchParams.get(k)) : undefined);
    const key = `${method} ${area}${rawId ? '/:id' : ''}${act ? `/${act}` : ''}`;
    if (rawId && !Number.isInteger(id)) throw new UserError('bad_request');
    const Password = z.string().max(200);
    switch (key) {
      case 'GET session': return auth.state(req);
      case 'POST session': await auth.login(req, res, (await body(req, z.object({ password: Password }))).password); return { ok: true };
      case 'POST password': await auth.setup(req, res, (await body(req, z.object({ password: Password }))).password); return { ok: true };
    }
    const session = auth.require(req);
    switch (key) {
      case 'DELETE session': auth.logout(req, res); return { ok: true };
      case 'PUT password': { const b = await body(req, z.object({ current: Password, next: Password })); await auth.change(req, res, b.current, b.next); return { ok: true }; }
      case 'GET status': {
        const run = num('run'), server = serverAt(run === undefined ? null : await store.modelUrl(run)), { name: model } = server.known(), { stats } = server;
        return { online: !!model, model, tokensPerSecond: server.tokensPerSecond(), active: stats.active, waiting: stats.waiting, calls: stats.calls, tokens: stats.tokens, lastError: stats.lastError };
      }
      case 'GET drafts': return store.drafts();
      case 'POST drafts': {
        const b = await body(req, z.object({ idea: z.string().trim().min(3).max(3000), count: z.number().int().min(1).max(20), language: z.enum(LANGUAGES) }));
        if (improper(b.idea)) throw new UserError('minors');
        const gone = new AbortController();
        res.on('close', () => gone.abort());
        res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' });
        const send = (o: unknown) => res.write(`${JSON.stringify(o)}\n`);
        try {
          // A world speaks the language its idea is written in, whatever the interface is set to.
          const draft = await mind.invent(b.idea, b.count, languageOf(b.idea) ?? b.language, (stage) => send({ stage }), gone.signal);
          send({ id: await store.saveDraft(b.idea, draft) });
        } catch (e) { if (!gone.signal.aborted) send({ error: errorInfo(e) }); }
        res.end();
        return undefined;
      }
      case 'GET drafts/:id': { const d = await store.draft(id); if (!d) throw new UserError('no_draft'); return d; }
      case 'PUT drafts/:id': await store.updateDraft(id, await body(req, DraftSchema)); return { ok: true };
      case 'POST drafts/:id/translate': {
        const { language } = await body(req, z.object({ language: z.enum(LANGUAGES) })), d = await store.draft(id); if (!d) throw new UserError('no_draft');
        const gone = new AbortController(); res.on('close', () => gone.abort());
        const draft = checked(DraftSchema, await translate(checked(DraftSchema, d.draft), language, d.idea, gone.signal)); await store.updateDraft(id, draft); return { draft };
      }
      case 'DELETE drafts/:id': await store.deleteDraft(id); return { ok: true };
      case 'POST drafts/:id/start': { const d = await store.draft(id); if (!d) throw new UserError('no_draft'); const draft = checked(DraftSchema, d.draft); const run = await store.createRun(draft.title, build(draft), draft.modelUrl); await (await sim(run)).start(); return { id: run }; }
      case 'GET runs': return (await Promise.all((await store.runs()).map(async (r) => ({ ...r, running: sims.has(r.id) ? (await sim(r.id)).status.running : false }))));
      case 'GET runs/:id': { const s = await sim(id); return { run: { ...await store.run(id), modelUrl: s.modelUrl }, step: s.step, state: await store.stateAt(id, s.step), status: s.status, index: await store.index(id), chapters: await store.chapters(id), marks: await store.marks(id, s.step) }; }
      case 'PATCH runs/:id': { const b = await body(req, z.object({ title: z.string().trim().min(1).max(80).optional(), resume: z.boolean().optional() })); if (b.title) await store.rename(id, b.title); if (b.resume !== undefined) await store.setResume(id, b.resume); return { ok: true }; }
      case 'DELETE runs/:id': { const s = await sim(id); await s.close(); await store.deleteRun(id); sims.delete(id); return { ok: true }; }
      case 'PUT runs/:id/model': { const { url } = await body(req, z.object({ url: ModelUrl.nullable() })), s = await sim(id); await store.setModelUrl(id, url); await s.useModel(url); return { ok: true }; }
      case 'GET runs/:id/export': {
        const run = await store.run(id); if (!run) throw new UserError('no_run');
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'content-disposition': `attachment; filename="world-${id}.json"; filename*=UTF-8''${encodeURIComponent(exportName(run.title)).replaceAll('\'', '%27')}` });
        // An export that breaks off cuts the connection, so the browser reports a failed download instead of keeping half a world.
        await pipeline(Readable.from(exportWorld(store, id)), res).catch((e) => { if (!res.destroyed || (e as NodeJS.ErrnoException).code !== 'ERR_STREAM_PREMATURE_CLOSE') console.error(`export ${id}:`, (e as Error).message); });
        return undefined;
      }
      case 'GET runs/:id/state': return store.stateAt(id, num('step') ?? 0);
      case 'GET runs/:id/events': return store.events(id, { step: num('step') ?? 1e9, before: num('before'), limit: num('limit'), person: url.searchParams.get('person') ?? undefined });
      case 'GET runs/:id/range': { const from = num('from') ?? 0, to = Math.min(num('to') ?? from, from + 60); const [steps, events] = await Promise.all([store.steps(id, from, to), store.stepEvents(id, from, to)]); return { steps, events }; }
      case 'POST runs/:id/play': { const b = await body(req, z.object({ hours: z.number().min(1).max(24 * 90).nullable().optional() })); const s = await sim(id); await s.start(b.hours ? s.world.t + b.hours * 60 : null); return s.status; }
      case 'POST runs/:id/jump': { const b = await body(req, z.object({ minutes: z.number().int().min(60).max(LONGEST) })); const s = await sim(id); await s.jump(b.minutes); return s.status; }
      case 'POST runs/:id/pause': { const s = await sim(id); await s.pause(); return s.status; }
      case 'POST runs/:id/branch': { const b = await body(req, z.object({ step: z.number().int().min(0), title: z.string().trim().min(1).max(80) })); const n = await store.branch(id, b.step, b.title); if (!n) throw new UserError('no_step'); return { id: n }; }
      case 'POST runs/:id/god': return { ok: true, ...await intervene(await sim(id), await body(req, Intervention)) };
      case 'GET runs/:id/stream': {
        const s = await sim(id);
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
        const send = (m: Message | { type: 'hello'; step: number }) => res.write(`data: ${JSON.stringify(m)}\n\n`);
        s.on('message', send); send({ type: 'hello', step: s.step }); send({ type: 'status', status: s.status });
        auth.track(session, res);
        const beat = setInterval(() => res.write(': \n\n'), 20_000);
        res.on('close', () => { clearInterval(beat); s.off('message', send); });
        return undefined;
      }
      default: res.writeHead(404, { 'content-type': 'application/json' }); res.end('{"error":{"code":"not_found"}}'); return undefined;
    }
  }

  function file(res: ServerResponse, pathname: string) {
    const dist = path.join(root, 'web/dist');
    let f = path.join(dist, path.normalize(decodeURIComponent(pathname)));
    if (!f.startsWith(dist + path.sep) || !path.extname(f) || !existsSync(f)) f = path.join(dist, 'index.html');
    if (!existsSync(f)) { res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' }); res.end('The interface is missing. Run "npm run build" first.'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'cache-control': f.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache' });
    createReadStream(f).pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://x');
      // Refuse foreign host names while only this computer may connect (DNS rebinding).
      if (config.host === '127.0.0.1' && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? '')) { res.writeHead(403); res.end(); return; }
      if (!url.pathname.startsWith('/api/')) { file(res, url.pathname); return; }
      const r = await api(req, res, url);
      if (r !== undefined && !res.headersSent) { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(r)); }
    } catch (e) {
      const known = e instanceof UserError;
      if (!known) console.error(e);
      if (!res.headersSent) { res.writeHead(known ? (e.info.code === 'login' ? 401 : 400) : 500, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: errorInfo(e) })); } else res.end();
    }
  });
  /** Worlds that lived when the server went down go on by themselves, with the same goal. One that cannot does not keep the others from it. */
  const resume = async () => { for (const { id, stopAt } of await store.interrupted()) await sim(id).then((s) => s.start(stopAt, true)).catch((e) => console.error(`run ${id}:`, (e as Error).message)); };
  return { server, resume, /** All worlds at once: whoever stops the server does not wait long. */ stop: () => Promise.allSettled([...sims.values()].map(async (s) => (await s).close())) };
}
