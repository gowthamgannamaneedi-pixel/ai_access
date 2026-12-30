import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { migrate, openDb, pendingMigrations, sessionSecret } from './db/index.js';

try {
  const config = loadConfig();
  const db = await openDb({ url: config.databaseUrl, dir: config.databaseDir, caCert: config.databaseCa });
  if (db.kind === 'pglite') await migrate(db);
  const pending = await pendingMigrations(db);
  if (pending.length) throw new Error(`The database needs an update first. Back it up, then run: npm run migrate\nWaiting: ${pending.join(', ')}`);

  config.jwtSecret = await sessionSecret(db, config);
  const server = createApp({ db, config }).listen(config.port, () => {
    console.log(`QuickBill is running at http://localhost:${config.port}`);
    if (db.kind === 'pglite') console.log('No DATABASE_URL: using the local database in .data');
  });
  const stop = () => server.close(async () => { await db.close(); process.exit(0); });
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
