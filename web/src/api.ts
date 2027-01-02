import type { DraftInput } from '../../server/src/build.ts';
import type { Run, StoredChapter, StoredEvent } from '../../server/src/db.ts';
import type { Patch } from '../../server/src/delta.ts';
import type { ErrorInfo } from '../../server/src/errors.ts';
import type { Language } from '../../server/src/i18n/index.ts';
import type { InventStage } from '../../server/src/mind.ts';
import type { Intervention, Reply } from '../../server/src/god.ts';
import type { Status } from '../../server/src/sim.ts';
import type { World } from '../../server/src/world.ts';

export type RunInfo = Run & { running: boolean };
export type RunDetail = { run: Run & { modelUrl: string | null }; step: number; state: World; status: Status; index: number[]; chapters: StoredChapter[]; marks: StoredEvent[] };
export type DraftInfo = { id: number; idea: string; title: string; people: number };
export type ModelStatus = { online: boolean; model: string | null; tokensPerSecond: number; active: number; waiting: number; lastError: ErrorInfo | null };

/** Sends an intervention. Nothing comes back if it failed, and the user has been told. */
export type Act = (a: Intervention, done?: string) => Promise<Reply | null>;

export class ApiError extends Error { readonly info: ErrorInfo; constructor(info: ErrorInfo) { super(info.code); this.info = info; } }
export const infoOf = (e: unknown): ErrorInfo => (e instanceof ApiError ? e.info : { code: 'internal', params: { detail: (e as Error).message } });

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try { res = await fetch(`/api/${path}`, { method, ...(method !== 'GET' && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) }) }); }
  catch { throw new ApiError({ code: 'server_down' }); }
  const j = await res.json().catch(() => ({})) as T & { error?: ErrorInfo };
  if (res.status === 401) loggedOut.dispatchEvent(new Event('change'));
  if (!res.ok) throw new ApiError(j.error ?? { code: 'internal', params: { detail: res.status } });
  return j;
}
/** Told whenever the server asks for a login, so the app can show it from anywhere. */
export const loggedOut = new EventTarget();
export type SessionState = { state: 'in' | 'out' } | { state: 'setup'; here: boolean };
export const api = {
  session: () => call<SessionState>('GET', 'session'), login: (password: string) => call('POST', 'session', { password }), logout: () => call('DELETE', 'session'),
  setPassword: (password: string) => call('POST', 'password', { password }), changePassword: (current: string, next: string) => call('PUT', 'password', { current, next }),
  status: (run?: number) => call<ModelStatus>('GET', run ? `status?run=${run}` : 'status'),
  runs: () => call<RunInfo[]>('GET', 'runs'), run: (id: number) => call<RunDetail>('GET', `runs/${id}`),
  drafts: () => call<DraftInfo[]>('GET', 'drafts'), draft: (id: number) => call<{ id: number; idea: string; draft: DraftInput }>('GET', `drafts/${id}`),
  saveDraft: (id: number, d: DraftInput) => call('PUT', `drafts/${id}`, d), deleteDraft: (id: number) => call('DELETE', `drafts/${id}`),
  translateDraft: (id: number, language: Language) => call<{ draft: DraftInput }>('POST', `drafts/${id}/translate`, { language }),
  startDraft: (id: number) => call<{ id: number }>('POST', `drafts/${id}/start`),
  deleteRun: (id: number) => call('DELETE', `runs/${id}`), rename: (id: number, title: string) => call('PATCH', `runs/${id}`, { title }), setResume: (id: number, resume: boolean) => call('PATCH', `runs/${id}`, { resume }),
  play: (id: number, hours: number | null = null) => call<Status>('POST', `runs/${id}/play`, { hours }), pause: (id: number) => call<Status>('POST', `runs/${id}/pause`), jump: (id: number, minutes: number) => call<Status>('POST', `runs/${id}/jump`, { minutes }),
  setModel: (id: number, url: string | null) => call('PUT', `runs/${id}/model`, { url }), exportUrl: (id: number) => `/api/runs/${id}/export`,
  branch: (id: number, step: number, title: string) => call<{ id: number }>('POST', `runs/${id}/branch`, { step, title }),
  god: (id: number, a: Intervention) => call<Reply>('POST', `runs/${id}/god`, a),
  state: (id: number, step: number) => call<World>('GET', `runs/${id}/state?step=${step}`),
  events: (id: number, q: { step: number; before?: number; limit?: number; person?: string }) => call<StoredEvent[]>('GET', `runs/${id}/events?${new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]))}`),
  range: (id: number, from: number, to: number) => call<{ steps: { n: number; t: number; patch: Patch | null }[]; events: StoredEvent[] }>('GET', `runs/${id}/range?from=${from}&to=${to}`),
};

export async function invent(idea: string, count: number, language: Language, onStage: (s: InventStage) => void, signal: AbortSignal): Promise<number> {
  const res = await fetch('/api/drafts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idea, count, language }), signal }).catch((e: unknown) => { throw signal.aborted ? e : new ApiError({ code: 'server_down' }); });
  if (res.status === 401) loggedOut.dispatchEvent(new Event('change'));
  if (!res.ok || !res.body) throw new ApiError(((await res.json().catch(() => ({}))) as { error?: ErrorInfo }).error ?? { code: 'internal', params: { detail: res.status } });
  let rest = '';
  for await (const chunk of res.body.pipeThrough(new TextDecoderStream()) as unknown as AsyncIterable<string>) {
    rest += chunk; const lines = rest.split('\n'); rest = lines.pop() ?? '';
    for (const l of lines) { const m = JSON.parse(l) as { stage?: InventStage; id?: number; error?: ErrorInfo }; if (m.error) throw new ApiError(m.error); if (m.stage) onStage(m.stage); if (m.id) return m.id; }
  }
  throw new ApiError({ code: 'cut_off' });
}
