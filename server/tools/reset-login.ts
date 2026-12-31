/** Forget the password and all sessions. The next visit on this computer sets a new one. Worlds are not touched. */
import { rmSync } from 'node:fs';
import path from 'node:path';
import { config } from '../src/config.ts';

rmSync(path.join(config.dataDir, 'auth.json'), { force: true });
console.log('The password is gone. Open the app on this computer to choose a new one.');
