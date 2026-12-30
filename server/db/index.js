import { randomBytes } from 'node:crypto';
import { readdir, readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const NUMERIC = 1700;
const DATE = 1082;
const migrationsDir = fileURLToPath(new URL('./migrations/', import.meta.url));

/**
 * One small interface over two databases: a real Postgres server when there is a
 * DATABASE_URL, and PGlite (Postgres inside Node) for development and tests.
 */
export async function openDb({ url, dir, caCert } = {}) {
  if (url) {
    const { default: pg } = await import('pg');
    pg.types.setTypeParser(NUMERIC, Number);
    pg.types.setTypeParser(DATE, (v) => v);
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    const pool = new pg.Pool({
      // sslmode in the address would override the ssl option below.
      connectionString: url.replace(/([?&])sslmode=[^&]*&?/, '$1').replace(/[?&]$/, ''),
      max: 5,
      connectionTimeoutMillis: 10_000,
      // Neon's identity can be checked without a certificate of its own. Supabase needs DATABASE_CA_CERT for that.
      ssl: local ? false : caCert ? { ca: caCert } : { rejectUnauthorized: /\.neon\.tech[:/?]/.test(url) },
    });
    pool.on('error', (err) => console.error('[db] idle connection lost:', err.message));
    return {
      kind: 'postgres',
      query: async (text, params) => (await pool.query(text, params)).rows,
      async tx(fn) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const result = await fn({
            query: async (text, params) => (await client.query(text, params)).rows,
            exec: (text) => client.query(text),
          });
          await client.query('COMMIT');
          return result;
        } catch (err) {
          await client.query('ROLLBACK').catch(() => {});
          throw err;
        } finally {
          client.release();
        }
      },
      close: () => pool.end(),
    };
  }

  const { PGlite } = await import('@electric-sql/pglite');
  if (dir) await mkdir(dir, { recursive: true });
  const lite = await PGlite.create(dir || 'memory://', { parsers: { [NUMERIC]: Number, [DATE]: (v) => v } });
  return {
    kind: 'pglite',
    query: async (text, params) => (await lite.query(text, params)).rows,
    tx: (fn) => lite.transaction((t) => fn({
      query: async (text, params) => (await t.query(text, params)).rows,
      exec: (text) => t.exec(text),
    })),
    close: () => lite.close(),
  };
}

export const migrationNames = async () => (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();

export async function pendingMigrations(db) {
  const [{ found }] = await db.query("SELECT to_regclass('public.schema_migrations') IS NOT NULL AS found");
  const done = found ? (await db.query('SELECT name FROM schema_migrations')).map((r) => r.name) : [];
  return (await migrationNames()).filter((name) => !done.includes(name));
}

/** The key that signs logins: the one from the settings, or a random one that is made once and kept in the database. */
export async function sessionSecret(db, config) {
  if (config.jwtSecret) return config.jwtSecret;
  const [row] = await db.query('UPDATE app_settings SET session_secret = COALESCE(session_secret, $1) RETURNING session_secret', [randomBytes(48).toString('hex')]);
  return row.session_secret;
}

/** Runs what is missing. Each file is one transaction: it applies fully or not at all. */
export async function migrate(db, { upTo } = {}) {
  await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');
  const applied = [];
  for (const name of await pendingMigrations(db)) {
    if (upTo && name > upTo) break;
    const sql = await readFile(new URL(name, new URL('./migrations/', import.meta.url)), 'utf8');
    await db.tx(async (t) => {
      await t.exec(sql);
      await t.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
    });
    applied.push(name);
  }
  return applied;
}
