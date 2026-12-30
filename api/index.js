// Vercel entry point. The app is made once and reused while the function stays warm.
import { createApp } from '../server/app.js';
import { loadConfig } from '../server/config.js';
import { openDb, pendingMigrations, sessionSecret } from '../server/db/index.js';

let ready;
async function start() {
  const config = loadConfig();
  const db = await openDb({ url: config.databaseUrl, caCert: config.databaseCa });
  const pending = await pendingMigrations(db);
  if (pending.length) throw new Error(`Run "npm run migrate" first. Waiting: ${pending.join(', ')}`);
  return createApp({ db, config: { ...config, jwtSecret: await sessionSecret(db, config), clientDir: null } });
}

export default async function handler(req, res) {
  try {
    ready ??= start();
    return (await ready)(req, res);
  } catch (err) {
    ready = undefined;
    console.error('[start]', err.message);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ code: 'NOT_READY', message: 'The server is not set up yet.' }));
  }
}
