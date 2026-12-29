// Gives a shop its owner after moving from version 1, or resets a forgotten owner password.
//   npm run set-owner -- you@example.com ["Shop name"]
import { checkEmail, hashPassword, temporaryPassword } from '../auth.js';
import { loadConfig } from '../config.js';
import { openDb } from '../db/index.js';

const [emailArg, shopName = 'My shop'] = process.argv.slice(2);
const config = loadConfig();
const db = await openDb({ url: config.databaseUrl, dir: config.databaseDir, caCert: config.databaseCa });
try {
  const email = checkEmail(emailArg);
  const password = temporaryPassword();
  const hash = await hashPassword(password);
  const [existing] = await db.query('SELECT u.id, s.name FROM users u JOIN shops s ON s.id = u.shop_id WHERE u.email = $1', [email]);
  let shop = existing?.name;
  if (existing) {
    await db.query(`UPDATE users SET role = 'owner', active = TRUE, password_hash = $2, token_version = token_version + 1,
      failed_logins = 0, locked_until = NULL WHERE id = $1`, [existing.id, hash]);
  } else {
    const shops = await db.query('SELECT id, name FROM shops WHERE LOWER(name) = LOWER($1)', [shopName]);
    if (shops.length !== 1) throw new Error(`Found ${shops.length} shops called "${shopName}". Give the exact name of one.`);
    shop = shops[0].name;
    await db.query(`INSERT INTO users (shop_id, name, email, password_hash, role) VALUES ($1, 'Owner', $2, $3, 'owner')`, [shops[0].id, email, hash]);
  }
  console.log(`${email} now owns "${shop}".\nTemporary password: ${password}\nSign in and change it under Settings.`);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
