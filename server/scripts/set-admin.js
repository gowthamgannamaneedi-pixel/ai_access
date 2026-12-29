// Makes somebody an admin of all shops, or resets a forgotten admin password.
//   npm run set-admin -- you@example.com
import { checkEmail, hashPassword, temporaryPassword } from '../auth.js';
import { loadConfig } from '../config.js';
import { openDb } from '../db/index.js';

const config = loadConfig();
const db = await openDb({ url: config.databaseUrl, dir: config.databaseDir, caCert: config.databaseCa });
try {
  const email = checkEmail(process.argv[2]);
  const password = temporaryPassword();
  await db.query(`INSERT INTO admins (email, password_hash) VALUES ($1, $2) ON CONFLICT (email) DO UPDATE
    SET password_hash = $2, token_version = admins.token_version + 1, failed_logins = 0, locked_until = NULL`, [email, await hashPassword(password)]);
  console.log(`${email} can now open the admin portal at /admin.\nTemporary password: ${password}\nSign in and change it.`);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
