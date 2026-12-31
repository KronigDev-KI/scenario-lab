/** Client for any OpenAI-compatible server. Built for llama-server behind Podkiln. */
import { readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { config } from './config.ts';
import { AppError, type ErrorInfo, errorInfo } from './errors.ts';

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
const tidyAll = (v: unknown): unknown => (typeof v === 'string' ? tidy(v) : Array.isArray(v) ? v.map(tidyAll) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tidyAll(x)])) : v);
export type Schema = Record<string, unknown>;
export type Ask = { system: string; user: string | string[]; schema: Schema; maxTokens?: number; temperature?: number; signal?: AbortSignal; /** The same number keeps the same place in the cache of the server. */ seat?: number };

export class LlmError extends AppError {
  readonly retry: boolean;
  /** The server itself is not available, as opposed to one bad answer. */
  readonly outage: boolean;
  constructor(code: string, retry: boolean, outage = false, params?: ErrorInfo['params']) { super(code, params); this.retry = retry; this.outage = outage; }
}

export const stats = { calls: 0, tokens: 0, promptTokens: 0, active: 0, waiting: 0, lastError: null as ErrorInfo | null, recent: [] as { at: number; tokens: number }[] };
export const tokensPerSecond = () => {
  const now = Date.now();
  stats.recent = stats.recent.filter((r) => now - r.at < 30_000);
  return Math.round(stats.recent.reduce((a, r) => a + r.tokens, 0) / 30);
};

const queue: (() => void)[] = [];
async function slot<T>(run: () => Promise<T>): Promise<T> {
  if (stats.active >= config.concurrency) { stats.waiting++; await new Promise<void>((r) => queue.push(r)); stats.waiting--; }
  stats.active++;
  try { return await run(); } finally { stats.active--; queue.shift()?.(); }
}

const base = new URL(config.llmUrl);
// A fresh connection each time: reused ones were cut by the proxy in between, which cost a whole answer.
const agent = base.protocol === 'https:'
  ? new https.Agent({ keepAlive: false, maxSockets: 16, ...(config.llmCa ? { ca: readFileSync(config.llmCa) } : config.llmInsecure ? { rejectUnauthorized: false } : {}) })
  : new http.Agent({ keepAlive: false, maxSockets: 16 });

export function request(path: string, body?: unknown, signal?: AbortSignal, timeout = config.timeoutMs): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const req = (base.protocol === 'https:' ? https : http).request(new URL(base.href.replace(/\/$/, '') + path), {
      agent, method: data ? 'POST' : 'GET', signal, timeout, headers: data ? { 'content-type': 'application/json', 'content-length': data.length } : {},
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

let model = { name: null as string | null, seats: 0, at: 0 };
let turn = 0;
/** The last two places are for everything that is not one person's thinking, so it pushes nobody out. */
const place = (seat?: number) => (model.seats < 4 ? {} : { id_slot: seat === undefined ? model.seats - 1 - (turn++ % 2) : seat % (model.seats - 2) });
/**
 * Whether the model has answered since somebody last asked for it. Any request wakes a stopped pod in Podkiln, so once a
 * model that was up goes away nothing here may ask again on its own: somebody may have stopped it to use the memory.
 */
let up = false;
export class ModelGone extends LlmError { constructor() { super('model_gone', false, true); } }
/** For display only. Never wakes the model. */
export const knownModel = () => ({ online: up, name: model.name });
/** Name of the loaded model, asked again now and then because it can be switched in Podkiln at any time. */
export async function modelName(maxAge = 30_000): Promise<string | null> {
  if (Date.now() - model.at < maxAge) return model.name;
  const name = await request('/v1/models', undefined, undefined, 8000)
    .then((r) => (r.status === 200 ? ((JSON.parse(r.text) as { data: { id: string }[] }).data[0]?.id ?? null) : null)).catch(() => null);
  const seats = name ? await request('/slots', undefined, undefined, 8000).then((r) => (r.status === 200 ? (JSON.parse(r.text) as unknown[]).length || 0 : 0)).catch(() => 0) : 0;
  model = { name: name?.split('/').pop()?.replace(/(-\d{5}-of-\d{5})?\.gguf$/, '') ?? null, seats, at: Date.now() };
  return model.name;
}
/** Each family has its own switch for answering without thinking first, and rejects the others. */
const noThinking = (name: string | null) => (/^hy\d/i.test(name ?? '') ? { reasoning_effort: 'no_think' } : { enable_thinking: false });

export async function ask<T>(a: Ask): Promise<T> {
  const wasUp = up;
  return slot(async () => {
    let last: Error = new LlmError('model_failed', false);
    for (let attempt = 0; attempt < 4; attempt++) {
      a.signal?.throwIfAborted();
      if (wasUp && !up) throw new ModelGone();
      if (attempt) await new Promise((r) => setTimeout(r, 800 * 2 ** attempt));
      try {
        const res = await request('/v1/chat/completions', {
          messages: [{ role: 'system', content: a.system }, ...[a.user].flat().map((content) => ({ role: 'user', content }))],
          max_tokens: a.maxTokens ?? 500, temperature: (a.temperature ?? 0.65) - attempt * 0.1, top_p: 0.95, min_p: 0.1, cache_prompt: true,
          chat_template_kwargs: noThinking(await modelName()), ...place(a.seat),
          response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema: a.schema } },
        }, a.signal);
        if (res.status >= 300) throw new LlmError('model_status', res.status >= 500 || res.status === 429, res.status !== 400, { status: res.status, detail: res.text.slice(0, 200) });
        up = true;
        const j = JSON.parse(res.text) as { choices: { message: { content: string }; finish_reason: string }[]; usage?: { completion_tokens: number; prompt_tokens: number } };
        stats.calls++; stats.tokens += j.usage?.completion_tokens ?? 0; stats.promptTokens += j.usage?.prompt_tokens ?? 0;
        stats.recent.push({ at: Date.now(), tokens: j.usage?.completion_tokens ?? 0 });
        const choice = j.choices[0];
        if (!choice || choice.finish_reason === 'length') throw new LlmError('answer_too_long', true);
        const value = tidyAll(JSON.parse(choice.message.content)) as T;
        stats.lastError = null;
        return value;
      } catch (e) {
        if (a.signal?.aborted) throw e;
        last = e instanceof AppError || e instanceof SyntaxError ? e : new LlmError('model_unreachable', true, true, { detail: (e as Error).message }); stats.lastError = errorInfo(last);
        // Not one bad answer, but no server behind the address any more.
        if (wasUp && last instanceof LlmError && last.outage && last.info.params?.status !== 429) { up = false; throw new ModelGone(); }
        if (e instanceof LlmError && !e.retry) break;
      }
    }
    throw last;
  });
}
