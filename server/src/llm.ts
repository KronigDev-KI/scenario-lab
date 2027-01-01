/** Client for any OpenAI-compatible server. Built for llama-server behind Podkiln. */
import { AsyncLocalStorage } from 'node:async_hooks';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { setTimeout as sleep } from 'node:timers/promises';
import { config } from './config.ts';
import { AppError, type ErrorInfo, errorInfo } from './errors.ts';
import { sheltered } from './minors.ts';

/** Only characters that Western European text uses, so a multilingual model cannot slip into another script. */
export const text = (max: number, min = 1) => ({ type: 'string', pattern: `^[A-Za-z0-9ÄÖÜäöüßéèáàçñ ,.!?:;()/%'’„“”‚‘…–-]{${min},${max}}$` });
/** Descriptions do without the hyphen: given one, the model sometimes strings a whole sentence together with it. */
export const prose = (max: number, min = 1) => ({ type: 'string', pattern: text(max, min).pattern.replace('…–-]', '…–]') });
/** Words said aloud, always in quotation marks. Having to open them keeps the model from describing instead of speaking. */
export const speech = ([open, close]: [string, string], max: number, optional: boolean) => { const said = text(max, 2).pattern.slice(1, -1).replace(/[„“”]/g, ''); return { type: 'string', pattern: optional ? `^(${open}${said}${close})?$` : `^${open}${said}${close}$` }; };
/** A text that ran into its limit ends at the last complete sentence instead of in the middle of a word. */
export function tidy(value: string): string {
  const v = value.replace(/\s+/g, ' ').trim();
  if (v.length < 60 || /[.!?…“”)]$/.test(v)) return v;
  const end = Math.max(v.lastIndexOf('. '), v.lastIndexOf('! '), v.lastIndexOf('? '));
  return end > 20 ? v.slice(0, end + 1) : `${v.slice(0, v.lastIndexOf(' '))} …`;
}
/** Sexual acts are never written out, whoever is talking. The prompts say so, and this holds where the model does it all the same. */
const EXPLICIT = /(?<!\p{L})(?:penis|vagina|vulva|clitoris|klitoris|erektion|erection|ejakul\p{L}*|ejaculat\p{L}*|orgasm\p{L}*|sperma|semen|masturb\p{L}*|penetrier\p{L}*|brustwarze\p{L}*|nipples?|fickt|(?:dringt|stößt)\s(?:\p{L}+\s){0,3}?in (?:sie|ihn|ihr|ihm)(?!\p{L})|(?:thrusts|pushes|enters)\s(?:\p{L}+\s){0,2}?(?:into )?(?:her|him)(?=\s*(?:[.,;]|$|and\s))|(?:zum|reaches) (?:höhepunkt|climax)|(?:zwischen|between) (?:ihren?|seinen?|her|his) (?:beinen?|schenkeln?|legs|thighs)|(?:spreizt|spreads) (?:ihre|seine|her|his) (?:beine|schenkel|legs))(?!\p{L})/iu;
export const decent = (v: string) => (EXPLICIT.test(v) ? v.split(/(?<=[.!?…])\s+/).filter((s) => !EXPLICIT.test(s)).join(' ') || '…' : v);
/** Now and then the model spells a whole German text without umlauts. Only sentences are touched, never a name that has to stay as it is. */
const SPELT = /(?<!\p{L})(?:da|hin|vor|wo|ge)?(?:fuer|ueber|spaet|frueh|zurueck|hoer|moecht|koenn|muess|waehr|naechs|schluess|tuer|buero|kuech|fuehl|haelt|traeg|laeuf|gruen|groess|stoer|schoen|haend|waer)\p{L}*/iu, TWINS: Record<string, string> = { ae: 'ä', oe: 'ö', ue: 'ü', Ae: 'Ä', Oe: 'Ö', Ue: 'Ü' };
export const umlauts = (s: string) => (s.length > 40 && SPELT.test(s) ? s.replace(/(?<![aeoqAEOQ])(?:[aou]e|[AOU]e)(?!l{2}|i|u|rst|\p{L}?(?!\p{L}))|(?<![aeoqAEOQ])(?:[ao]e|ue(?=r|n|l|h))(?=\p{L}(?!\p{L}))/gu, (x) => TWINS[x]!) : s);
/** `kids` are the names of all children of the world that asks: no text says anything of them that it must not, whatever it was asked for. */
const tidyAll = (v: unknown, kids: string[] = []): unknown => (typeof v === 'string' ? tidy(umlauts(sheltered(decent(v), kids))) : Array.isArray(v) ? v.map((x) => tidyAll(x, kids)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tidyAll(x, kids)])) : v);
export type Schema = Record<string, unknown>;
export type Ask = { system: string; user: string | string[]; schema: Schema; maxTokens?: number; /** How many tokens it may think before it answers. */ think?: number; temperature?: number; signal?: AbortSignal; /** Whose thinking this is. The same person of the same world keeps the same place in the cache of the server. */ seat?: string };

export class LlmError extends AppError {
  readonly retry: boolean;
  /** The server itself is not available, as opposed to one bad answer. */
  readonly outage: boolean;
  constructor(code: string, retry: boolean, outage = false, params?: ErrorInfo['params']) { super(code, params); this.retry = retry; this.outage = outage; }
}

/** Which world is asking and which server it uses. Set once around all work of a world, so that no single question can forget it. */
const asking = new AsyncLocalStorage<{ world: number; url: string | null; since: number; kids: string[] }>();
/** `since` is when somebody last wanted this work done, 0 if nobody has since the lab started. A model that was stopped after that is left alone. */
export const askFor = <T>(world: number, url: string | null, work: () => Promise<T>, since = Date.now(), kids: string[] = []) => asking.run({ world, url, since, kids }, work);

export class ModelGone extends LlmError { constructor() { super('model_gone', false, true); } }
/** Each family has its own switch for answering without thinking first, and rejects the others. Mistral has none: only an empty budget stops it. */
const thinking = (name: string | null, tokens: number) => {
  const hy = /^hy\d/i.test(name ?? '');
  return tokens ? { chat_template_kwargs: { ...(!hy && { enable_thinking: true }), reasoning_effort: 'low' }, reasoning_budget_tokens: tokens }
    : { chat_template_kwargs: hy ? { reasoning_effort: 'no_think' } : { enable_thinking: false }, reasoning_budget_tokens: 0 };
};
/** Somebody who has not thought for this long gives up their place in the cache if another person needs it. */
const AWAY = 10 * 60_000;

/** One model server: its queue, its model and who sits where in its cache. */
export class Server {
  readonly stats = { calls: 0, tokens: 0, promptTokens: 0, active: 0, waiting: 0, lastError: null as ErrorInfo | null, recent: [] as { at: number; tokens: number }[] };
  private readonly base: URL;
  private readonly agent: http.Agent;
  private readonly queue: (() => void)[] = [];
  private readonly seated = new Map<string, { place: number; used: number }>();
  private model = { name: null as string | null, seats: 0, at: 0 };
  private turn = 0;
  /**
   * Whether the model has answered since somebody last asked for it. Any request wakes a stopped pod in Podkiln, so once a
   * model that was up goes away nothing here may ask again on its own: somebody may have stopped it to use the memory.
   */
  private up = false;
  /** When it went away. Several worlds can share a server, and none of those that ran at that moment may wake it again. */
  private goneAt = 0;

  constructor(url: string) {
    this.base = new URL(url);
    // A fresh connection each time: reused ones were cut by the proxy in between, which cost a whole answer.
    this.agent = this.base.protocol === 'https:'
      ? new https.Agent({ keepAlive: false, maxSockets: 16, ...(config.llmCa ? { ca: readFileSync(config.llmCa) } : config.llmInsecure ? { rejectUnauthorized: false } : {}) })
      : new http.Agent({ keepAlive: false, maxSockets: 16 });
  }

  /** Whoever gives up leaves the queue at once, so a pause never waits for the answers of another world. */
  private async slot<T>(run: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    signal?.throwIfAborted();
    if (this.stats.active >= config.concurrency) {
      this.stats.waiting++;
      let leave = () => {};
      try { await new Promise<void>((ok, bad) => { this.queue.push(ok); leave = () => { const i = this.queue.indexOf(ok); if (i >= 0) { this.queue.splice(i, 1); bad(signal!.reason); } }; signal?.addEventListener('abort', leave); }); } finally { this.stats.waiting--; signal?.removeEventListener('abort', leave); }
    }
    this.stats.active++;
    try { return await run(); } finally { this.stats.active--; this.queue.shift()?.(); }
  }

  /**
   * Whether a server that starts models on demand is there, but the model is not. A preflight is the one question that
   * Podkiln answers itself without starting anything, and only then with a star. Everybody else counts as awake.
   */
  private asleep(signal?: AbortSignal): Promise<boolean> {
    return new Promise((ok) => {
      const req = (this.base.protocol === 'https:' ? https : http).request(new URL(this.base.href.replace(/\/$/, '') + '/v1/chat/completions'), { agent: this.agent, method: 'OPTIONS', signal, timeout: 8000 }, (res) => { res.resume(); ok(res.statusCode === 204 && res.headers['access-control-allow-methods'] === '*'); });
      req.on('timeout', () => req.destroy()); req.on('error', () => ok(false)); req.end();
    });
  }

  private request(path: string, body?: unknown, signal?: AbortSignal, timeout = config.timeoutMs): Promise<{ status: number; text: string }> {
    return new Promise((resolve, reject) => {
      const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
      const req = (this.base.protocol === 'https:' ? https : http).request(new URL(this.base.href.replace(/\/$/, '') + path), {
        agent: this.agent, method: data ? 'POST' : 'GET', signal, timeout, headers: data ? { 'content-type': 'application/json', 'content-length': data.length } : {},
      }, (res) => {
        let t = '';
        res.setEncoding('utf8');
        res.on('data', (c) => { t += c; });
        res.on('end', () => resolve({ status: res.statusCode ?? 0, text: t }));
        res.on('error', reject);
      });
      req.on('timeout', () => req.destroy(new LlmError('model_timeout', true, true)));
      req.on('error', reject);
      req.end(data);
    });
  }

  tokensPerSecond() {
    const now = Date.now();
    this.stats.recent = this.stats.recent.filter((r) => now - r.at < 30_000);
    return Math.round(this.stats.recent.reduce((a, r) => a + r.tokens, 0) / 30);
  }
  /** For display only. Never wakes the model. */
  known() { return { online: this.up, name: this.model.name }; }
  /** Name of the loaded model, asked again now and then because it can be switched in Podkiln at any time. */
  async modelName(maxAge = 30_000, signal?: AbortSignal): Promise<string | null> {
    if (Date.now() - this.model.at < maxAge) return this.model.name;
    const name = await this.request('/v1/models', undefined, signal, 8000)
      .then((r) => (r.status === 200 ? ((JSON.parse(r.text) as { data: { id: string }[] }).data[0]?.id ?? null) : null)).catch(() => null);
    const seats = name ? await this.request('/slots', undefined, signal, 8000).then((r) => (r.status === 200 ? (JSON.parse(r.text) as unknown[]).length || 0 : 0)).catch(() => 0) : 0;
    signal?.throwIfAborted();
    this.model = { name: name?.split('/').pop()?.replace(/(-\d{5}-of-\d{5})?\.gguf$/, '') ?? null, seats, at: Date.now() };
    return this.model.name;
  }

  /**
   * Where an answer is worked out. The last two places are for everything that is not one person's thinking, so it pushes
   * nobody out. Everybody else gets a place of their own and keeps it. If there are more people than places, some share
   * one for good: passing places on in turn would cost everybody their cache.
   */
  private place(who?: string) {
    const { seats } = this.model, n = seats - 2;
    if (seats < 4) return {};
    if (who === undefined) return { id_slot: seats - 1 - (this.turn++ % 2) };
    const now = Date.now(), all = Array.from({ length: n }, () => ({ busy: 0, used: 0 }));
    for (const [k, s] of this.seated) { const p = all[s.place]; if (k !== who && p) { if (now - s.used < AWAY) p.busy++; p.used = Math.max(p.used, s.used); } }
    const best = all.reduce((b, p, i) => (p.busy < all[b]!.busy || (p.busy === all[b]!.busy && p.used < all[b]!.used) ? i : b), 0), old = this.seated.get(who)?.place ?? n;
    const at = old < n && (!all[old]!.busy || all[best]!.busy) ? old : best;
    // Whoever sat here and left has lost their cache, and looks for a new place when they come back.
    for (const [k, s] of this.seated) if (s.place >= n || (s.place === at && now - s.used >= AWAY)) this.seated.delete(k);
    this.seated.set(who, { place: at, used: now });
    return { id_slot: at };
  }

  async ask<T>(a: Ask, world: number | null = null, since = Date.now(), kids: string[] = []): Promise<T> {
    const wasUp = this.up, { stats } = this;
    return this.slot(async () => {
      let last: Error = new LlmError('model_failed', false);
      for (let attempt = 0; attempt < 4; attempt++) {
        a.signal?.throwIfAborted();
        if (!this.up && (wasUp || this.goneAt > since)) throw new ModelGone();
        // A world that goes on by itself after a restart waits for its model instead of waking it: somebody may have stopped it meanwhile.
        if (!this.up && !since && await this.asleep(a.signal)) throw stats.lastError = null, new LlmError('model_asleep', false, true);
        if (attempt) await sleep(800 * 2 ** attempt, undefined, { signal: a.signal });
        try {
          const res = await this.request('/v1/chat/completions', {
            messages: [{ role: 'system', content: a.system }, ...[a.user].flat().map((content) => ({ role: 'user', content }))],
            max_tokens: (a.maxTokens ?? 500) + (a.think ?? 0), temperature: (a.temperature ?? 0.65) - attempt * 0.1, top_p: 0.95, min_p: 0.1, cache_prompt: true,
            ...thinking(await this.modelName(undefined, a.signal), a.think ?? 0), ...this.place(a.seat && `${world}/${a.seat}`),
            response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema: a.schema } },
          }, a.signal);
          if (res.status >= 300) throw new LlmError('model_status', res.status >= 500 || res.status === 429, res.status !== 400, { status: res.status, detail: res.text.slice(0, 200) });
          this.up = true;
          const j = JSON.parse(res.text) as { choices: { message: { content: string }; finish_reason: string }[]; usage?: { completion_tokens: number; prompt_tokens: number } };
          stats.calls++; stats.tokens += j.usage?.completion_tokens ?? 0; stats.promptTokens += j.usage?.prompt_tokens ?? 0;
          stats.recent.push({ at: Date.now(), tokens: j.usage?.completion_tokens ?? 0 });
          const choice = j.choices[0];
          if (!choice || choice.finish_reason === 'length') throw new LlmError('answer_too_long', true);
          const value = tidyAll(JSON.parse(choice.message.content), kids) as T;
          stats.lastError = null;
          return value;
        } catch (e) {
          if (a.signal?.aborted) throw e;
          last = e instanceof AppError || e instanceof SyntaxError ? e : new LlmError('model_unreachable', true, true, { detail: (e as Error).message }); stats.lastError = errorInfo(last);
          // Not one bad answer, but no server behind the address any more.
          if (wasUp && last instanceof LlmError && last.outage && last.info.params?.status !== 429) { if (this.up) this.goneAt = Date.now(); this.up = false; throw new ModelGone(); }
          if (e instanceof LlmError && !e.retry) break;
        }
      }
      throw last;
    }, a.signal);
  }
}

const servers = new Map<string, Server>();
/** The server behind an address, or the shared one. Worlds with the same address share it, and with it one queue. */
export function serverAt(url: string | null = null): Server {
  const key = (url ?? config.llmUrl).replace(/(\/v1)?\/*$/, '');
  let s = servers.get(key);
  if (!s) servers.set(key, s = new Server(key));
  return s;
}
// A wrong LLM_URL shows at the start and not with the first question.
serverAt();
export const ask = <T>(a: Ask): Promise<T> => { const from = asking.getStore(); return serverAt(from?.url).ask<T>(a, from?.world, from?.since, from?.kids); };
