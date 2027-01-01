import { existsSync } from 'node:fs';
import path from 'node:path';

export const root = path.resolve(import.meta.dirname, '../..');
const envFile = path.join(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);
const env = process.env;

export const config = {
  llmUrl: env.LLM_URL ?? 'http://127.0.0.1:8080',
  llmCa: env.LLM_CA || null,
  llmInsecure: env.LLM_INSECURE_TLS === 'true',
  concurrency: Number(env.LLM_CONCURRENCY ?? 6),
  /** How many tokens the game master may think before it decides what comes of an act. 0 is off. */
  think: Number(env.LLM_THINK ?? 0),
  timeoutMs: Number(env.LLM_TIMEOUT_MS ?? 300_000),
  port: Number(env.PORT ?? 7300),
  host: env.HOST ?? '127.0.0.1',
  dataDir: env.DATA_DIR ?? path.join(root, 'data'),
};
