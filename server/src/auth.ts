/** One person, one password. The file holds only a salted hash of it, and hashes of the session keys. */
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { UserError } from './errors.ts';

const COOKIE = 'scenario_lab', DAYS = 30, LIFE = DAYS * 86_400_000, COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const MIN_PASSWORD = 8;
type Data = { salt: string; hash: string; sessions: { key: string; until: number }[] };

const derive = (password: string, salt: string) => new Promise<Buffer>((ok, bad) => scrypt(password.normalize('NFKC'), Buffer.from(salt, 'hex'), 32, COST, (e, k) => (e ? bad(e) : ok(k))));
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
/** Only somebody at this very computer may choose the first password. A proxy in front makes everybody look local. */
const isHere = (req: IncomingMessage) => /^(::ffff:)?127\.|^::1$/.test(req.socket.remoteAddress ?? '') && !req.headers['x-forwarded-for'] && !req.headers.forwarded;

export class Auth {
  private readonly file: string;
  private failures = 0; private blockedUntil = 0; private busy = false;
  private readonly streams = new Map<ServerResponse, string>();
  constructor(dir: string) { mkdirSync(dir, { recursive: true }); this.file = path.join(dir, 'auth.json'); }

  /** Read every time, so that a reset from the command line counts at once. */
  private read(): Data | null { return existsSync(this.file) ? JSON.parse(readFileSync(this.file, 'utf8')) as Data : null; }
  private write(d: Data) { const next = `${this.file}.new`; writeFileSync(next, JSON.stringify(d), { mode: 0o600 }); renameSync(next, this.file); }
  private key(req: IncomingMessage) { const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(req.headers.cookie ?? ''); return m ? digest(m[1]!) : null; }
  private cookie(req: IncomingMessage, res: ServerResponse, token: string | null) {
    const safe = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    res.setHeader('set-cookie', `${COOKIE}=${token ?? ''}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${token ? DAYS * 86_400 : 0}${safe}`);
  }
  private open(req: IncomingMessage, res: ServerResponse, d: Data) {
    const token = randomBytes(32).toString('base64url'), now = Date.now();
    this.write({ ...d, sessions: [...d.sessions.filter((s) => s.until > now).slice(-19), { key: digest(token), until: now + LIFE }] });
    this.cookie(req, res, token);
  }
  private valid(req: IncomingMessage, d: Data | null) { const key = this.key(req); return key && d?.sessions.some((s) => s.key === key && s.until > Date.now()) ? key : null; }

  state(req: IncomingMessage) { const d = this.read(); return d ? { state: this.valid(req, d) ? 'in' as const : 'out' as const } : { state: 'setup' as const, here: isHere(req) }; }
  /** Throws unless the request belongs to a session. */
  require(req: IncomingMessage) { const key = this.valid(req, this.read()); if (!key) throw new UserError('login'); return key; }

  /** One guess at a time. After five wrong ones every further one costs more waiting, up to a minute. */
  private async check(d: Data, password: string) {
    const wait = Math.ceil((this.blockedUntil - Date.now()) / 1000);
    if (wait > 0) throw new UserError('too_many', { seconds: wait });
    if (this.busy) throw new UserError('too_many', { seconds: 1 });
    this.busy = true;
    try {
      if (timingSafeEqual(await derive(password, d.salt), Buffer.from(d.hash, 'hex'))) { this.failures = 0; return; }
      if (++this.failures >= 5) this.blockedUntil = Date.now() + Math.min(60, 2 ** (this.failures - 4)) * 1000;
      throw new UserError('wrong_password');
    } finally { this.busy = false; }
  }
  private async fresh(password: string): Promise<Data> {
    if (password.length < MIN_PASSWORD) throw new UserError('short_password', { min: MIN_PASSWORD });
    const salt = randomBytes(16).toString('hex');
    return { salt, hash: (await derive(password, salt)).toString('hex'), sessions: [] };
  }

  async setup(req: IncomingMessage, res: ServerResponse, password: string) {
    if (!isHere(req)) throw new UserError('setup_elsewhere');
    const d = await this.fresh(password);
    if (this.read()) throw new UserError('login');
    this.open(req, res, d);
  }
  async login(req: IncomingMessage, res: ServerResponse, password: string) {
    const d = this.read(); if (!d) throw new UserError('login');
    await this.check(d, password);
    this.open(req, res, this.read() ?? d);
  }
  logout(req: IncomingMessage, res: ServerResponse) {
    const d = this.read(), key = this.key(req);
    if (d && key) { this.write({ ...d, sessions: d.sessions.filter((s) => s.key !== key) }); this.close(key); }
    this.cookie(req, res, null);
  }
  /** A new password ends every other session. */
  async change(req: IncomingMessage, res: ServerResponse, current: string, next: string) {
    const d = this.read(); if (!d) throw new UserError('login');
    await this.check(d, current);
    this.open(req, res, await this.fresh(next)); this.close();
  }

  /** Open streams end together with their session. */
  track(key: string, res: ServerResponse) { this.streams.set(res, key); res.on('close', () => this.streams.delete(res)); }
  private close(key?: string) { for (const [res, k] of this.streams) if (!key || k === key) res.end(); }
}
