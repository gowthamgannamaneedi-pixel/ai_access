import { loadConfig } from '../config.js';
import { migrate, openDb } from '../db/index.js';

const config = loadConfig();
const db = await openDb({ url: config.databaseUrl, dir: config.databaseDir, caCert: config.databaseCa });
try {
  const applied = await migrate(db);
  console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'The database is already up to date.');
} finally {
  await db.close();
}
