import { createApp } from './app.ts';
import { config } from './config.ts';
import { Store } from './db.ts';

const store = await Store.open();
const { server, resume, stop } = createApp(store);
server.listen(config.port, config.host, () => console.log(`Scenario Lab is running: http://${config.host === '0.0.0.0' ? 'localhost' : config.host}:${config.port}`));
void resume();
let closing = false;
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, async () => {
  if (closing) process.exit(1);
  closing = true;
  await stop(); await store.pg.close(); process.exit(0);
});
