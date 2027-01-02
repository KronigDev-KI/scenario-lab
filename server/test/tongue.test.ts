/** A draft is in one language from end to end. The model is played by a small server that puts a mark on everything it is given. */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import type { DraftInput } from '../src/build.ts';
import { draft } from './fixture.ts';
import { fakeModel } from './model.ts';

const DE: Record<string, string> = { 'Main Room': 'Hauptraum', 'Small Storage': 'Kleines Lager', 'Water bottle': 'Wasserflasche', 'Wants to search the small rooms for another exit.': 'Will die kleinen Räume nach einem Ausgang absuchen.' };
const model = await fakeModel({ answer: (a) => { const all = a.messages.at(-1)!.content.split('\nTEXTE:\n').at(-1)!; return Object.fromEntries(Object.keys(a.response_format.json_schema.schema.properties ?? {}).map((k) => { const at = new RegExp(`^${k}: (.*)$`, 'm').exec(all)?.[1] ?? ''; return [k, DE[at] ?? `Das ist jetzt: ${at}`]; })); } });
// The address of the model is read once, so everything that knows it comes after this.
process.env.LLM_URL = model.url;
const { astray, translate } = await import('../src/tongue.ts'), { createApp } = await import('../src/app.ts'), { Store } = await import('../src/db.ts');
const dir = mkdtempSync(path.join(os.tmpdir(), 'lab-')), store = await Store.open(null), app = createApp(store, dir); await new Promise<void>((ok) => app.server.listen(0, '127.0.0.1', ok));
after(async () => { app.server.closeAllConnections(); app.server.close(); await store.pg.close(); model.close(); rmSync(dir, { recursive: true }); });

const english = () => { const d = draft(); d.places[0]!.name = 'Main Room'; d.places[1]!.name = 'Small Storage'; d.places[0]!.exits = ['Small Storage']; d.places[1]!.lock = { key: { place: 'Main Room' } }; for (const p of d.people) p.place = 'Main Room'; d.people[0]!.goal = 'Wants to search the small rooms for another exit.'; d.items = [{ name: 'Water bottle', kind: 'drink', qty: 2, place: 'Small Storage', hidden: false }]; return d; };

test('English texts in a German world become German, and everything that names a place follows', async () => {
  const from = english(), d = await translate(from, 'de', 'Es gibt einen Hauptraum.');
  assert.deepEqual(d.places.map((o) => o.name), ['Hauptraum', 'Kleines Lager']); assert.deepEqual(d.places[0]!.exits, ['Kleines Lager']); assert.deepEqual(d.places[1]!.lock, { key: { place: 'Hauptraum' } });
  assert.ok(d.people.every((p) => p.place === 'Hauptraum')); assert.equal(d.people[0]!.goal, 'Will die kleinen Räume nach einem Ausgang absuchen.'); assert.deepEqual(d.people.map((p) => p.name), ['Mara', 'Tom', 'Lea']); assert.deepEqual([d.items[0]!.name, d.items[0]!.place], ['Wasserflasche', 'Kleines Lager']);
  assert.equal(d.premise, 'Ein Bunker.', 'what is German already stays'); assert.ok(!astray(d)); assert.equal(from.places[0]!.name, 'Main Room', 'the draft it came from is untouched');
  assert.ok(model.asked.some((a) => a.messages.at(-1)!.content.includes('Main Room = Hauptraum')), 'the long texts know the new names');
  const n = model.asked.length; assert.deepEqual(await translate(draft(), 'de'), draft()); assert.equal(model.asked.length, n, 'nothing is asked where nothing is astray');
});

test('a draft changes its language from the editor, and a new world speaks the one of its idea', async () => {
  const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}/api/`, send = (where: string, body: unknown, cookie = '') => fetch(base + where, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) });
  const id = await store.saveDraft('Es gibt einen Hauptraum.', english()), cookie = (await send('password', { password: 'test-only-first' })).headers.get('set-cookie')!.split(';')[0]!;
  const r = await send(`drafts/${id}/translate`, { language: 'de' }, cookie); assert.equal(r.status, 200); const { draft: d } = await r.json() as { draft: DraftInput }; assert.equal(d.places[0]!.name, 'Hauptraum'); assert.deepEqual((await store.draft(id))!.draft, d, 'it is stored like that');
  // The interface is English, the idea is not. How the world turns out does not matter here.
  model.asked.length = 0; const gone = send('drafts', { idea: 'Fünf Männer sitzen in einem Keller fest und die Tür ist zu.', count: 2, language: 'en' }, cookie); while (!model.asked.length) await new Promise((ok) => setTimeout(ok, 20));
  assert.match(model.asked[0]!.messages[0]!.content, /^Du entwirfst/); await (await gone).body?.cancel();
});
