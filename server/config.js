import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const dataDir = path.join(root, '.data');

// This one was published with version 1, so anybody can sign a login with it.
const LEAKED_SECRETS = ['quickbill_super_secret_jwt_key_2026_safe'];

function localSecret() {
  const file = path.join(dataDir, 'session-secret');
  if (existsSync(file)) return readFileSync(file, 'utf8');
  mkdirSync(dataDir, { recursive: true });
  const secret = randomBytes(48).toString('hex');
  writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production' || Boolean(env.VERCEL);
  const problems = [];
  if (production && !env.DATABASE_URL) problems.push('DATABASE_URL is missing. Without it, bills would be lost.');
  // An old or weak key is never used: the server makes a safe one of its own instead.
  const unsafe = Boolean(env.JWT_SECRET) && (LEAKED_SECRETS.includes(env.JWT_SECRET) || (production && env.JWT_SECRET.length < 32));
  if (unsafe) console.warn('[config] JWT_SECRET is not safe, so it is ignored.');
  if (problems.length) throw new Error(`QuickBill cannot start:\n- ${problems.join('\n- ')}`);

  return {
    production,
    port: Number(env.PORT) || 5000,
    databaseUrl: env.DATABASE_URL || '',
    databaseCa: env.DATABASE_CA_CERT || '',
    databaseDir: path.join(dataDir, 'db'),
    // Empty on a live server without one: it then keeps its own in the database, see sessionSecret.
    jwtSecret: (!unsafe && env.JWT_SECRET) || (production ? '' : localSecret()),
    allowSignup: env.ALLOW_SIGNUP !== 'false',
    clientDir: path.join(root, 'client'),
  };
}
