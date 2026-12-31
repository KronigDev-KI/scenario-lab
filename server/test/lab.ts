/** The real server in a process of its own, so that it can be killed like in a power cut. */
import assert from 'node:assert/strict';
import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { type AddressInfo, createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';

const freePort = async () => { const s = createServer(); await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok)); const { port } = s.address() as AddressInfo; await new Promise((ok) => s.close(ok)); return port; };

export function lab(modelUrl: string) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'lab-restart-'));
  let server: ChildProcess | null = null;
  async function boot() {
    const port = await freePort();
    const child = server = spawn(process.execPath, ['server/src/main.ts'], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: dir, LLM_URL: modelUrl }, stdio: ['ignore', 'pipe', 'inherit'] });
    await new Promise<void>((ok, bad) => { child.stdout!.on('data', (d) => String(d).includes('running') && ok()); child.on('exit', () => bad(new Error('the server did not start'))); });
    let cookie = '';
    const call = async <T>(method: string, where: string, body?: unknown) => {
      const r = await fetch(`http://127.0.0.1:${port}/api/${where}`, { method, headers: { cookie, ...(body !== undefined && { 'content-type': 'application/json' }) }, ...(body !== undefined && { body: JSON.stringify(body) }) });
      cookie = r.headers.get('set-cookie')?.split(';')[0] ?? cookie;
      assert.equal(r.status, 200, `${method} ${where}`);
      return await r.json() as T;
    };
    return { call, kill: async () => { child.kill('SIGKILL'); await once(child, 'exit'); } };
  }
  const clean = async () => { if (server && server.exitCode === null && !server.signalCode) { server.kill('SIGKILL'); await once(server, 'exit'); } rmSync(dir, { recursive: true, maxRetries: 10, retryDelay: 200 }); };
  return { dir, boot, clean };
}
