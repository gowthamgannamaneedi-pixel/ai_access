// Runs when Vercel builds the site. The live site gets its tables here, so nobody has to run anything by hand.
// Test copies (previews) never touch a database.
import { openDb, migrate } from '../db/index.js';

const url = process.env.DATABASE_URL;
if (process.env.VERCEL_ENV !== 'production') console.log('Test copy: the database is left alone.');
else if (!url) console.log('No DATABASE_URL yet. The pages are published, but nobody can sign in until a database is connected.');
else {
  const db = await openDb({ url, caCert: process.env.DATABASE_CA_CERT });
  try {
    const applied = await migrate(db);
    console.log(applied.length ? `Database updated: ${applied.join(', ')}` : 'The database is already up to date.');
  } finally { await db.close(); }
}
