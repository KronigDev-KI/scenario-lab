/** Compares models on real decisions: node server/tools/bench.ts <exported world>. Pause running worlds first, then pick the model on the server. */
import { readFileSync } from 'node:fs';
import { texts } from '../src/i18n/index.ts';
import { ask, serverAt } from '../src/llm.ts';
import { decide } from '../src/mind.ts';
import type { World } from '../src/world.ts';

const file = process.argv[2];
if (!file) { console.error('Usage: node server/tools/bench.ts <exported world.json>'); process.exit(1); }
const { end: state } = JSON.parse(readFileSync(file, 'utf8')) as { end: World }, server = serverAt(), { stats } = server;
const people = state.people.filter((p) => p.alive && !p.sleeping).slice(0, 8);
const measure = async (label: string, run: () => Promise<unknown[]>) => {
  const before = { ...stats }, from = Date.now(), answers = await run(), s = (Date.now() - from) / 1000;
  const tokens = stats.tokens - before.tokens;
  console.log(`${label}: ${answers.length} answers in ${s.toFixed(1)} s, ${(s / answers.length).toFixed(2)} s each, ${(tokens / s).toFixed(0)} tokens/s`);
  return answers;
};
console.log(await server.modelName(0), '· world', state.language, '· step t', state.t);
await ask({ system: 'Hi', user: 'Hi', schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] }, maxTokens: 20 });
const cold = await measure('first round', () => Promise.all(people.map((p) => decide(state, p))));
// A second round after a new memory shows what a turn costs once everybody is in the cache.
for (const p of people) p.memories.push({ t: state.t, text: texts(state.language).god.ruled('-'), weight: 1, turn: p.turn });
await measure('next round', () => Promise.all(people.map((p) => decide(state, p))));
cold.forEach((m, i) => { const { thought, action, words, feelings, plan } = m as Awaited<ReturnType<typeof decide>>; console.log(`\n${people[i]!.name} [${action}] ${thought}\n  „${words ?? ''}“ ${JSON.stringify(feelings ?? [])} → ${plan}`); });
