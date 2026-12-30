import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { BUSINESS } from '../client/js/business.js';
import { TRIAL_DAYS, addDays } from '../client/js/plans.js';
import { HttpError, bad, text, today } from './http.js';

const COOKIE = 'qb_session';
const DAYS = 14;
const MAX_FAILURES = 8;
// Compared when the email is unknown, so both cases take equally long.
const DUMMY_HASH = bcrypt.hashSync('no-such-user', 10);

export const hashPassword = (password) => bcrypt.hash(password, 10);

export function checkPassword(value) {
  if (typeof value !== 'string' || value.length < 8) throw bad('Use a password with at least 8 characters.', 'WEAK_PASSWORD');
  if (Buffer.byteLength(value) > 72) throw bad('Use a password of 72 characters or fewer.', 'WEAK_PASSWORD');
  return value;
}
export function checkEmail(value) {
  const email = text(value, 'Email', { required: true, max: 200 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('That email address does not look right.');
  return email;
}
export const emailTaken = () => new HttpError(409, 'EMAIL_TAKEN', 'That email already has an account.');

const shopView = (r) => ({
  id: r.shop_id, name: r.shop_name, address: r.address, phone: r.shop_phone, gstin: r.gstin, upiId: r.upi_id,
  receiptNote: r.receipt_note, pricesIncludeTax: r.prices_include_tax, roundToRupee: r.round_to_rupee, invoicePrefix: r.invoice_prefix,
  businessType: r.business_type, tables: r.tables, plan: r.plan, paidUntil: r.paid_until,
});

export async function loadSession(db, userId) {
  const [row] = await db.query(
    `SELECT u.id, u.name, u.email, u.role, u.token_version, s.id AS shop_id, s.name AS shop_name, s.address, s.phone AS shop_phone,
            s.gstin, s.upi_id, s.receipt_note, s.prices_include_tax, s.round_to_rupee, s.invoice_prefix,
            s.business_type, s.tables, s.plan, s.paid_until
     FROM users u JOIN shops s ON s.id = u.shop_id WHERE u.id = $1 AND u.active AND s.active`, [userId]);
  if (!row) return null;
  return { version: row.token_version, user: { id: row.id, name: row.name, email: row.email, role: row.role }, shop: shopView(row) };
}

export function authenticate({ db, config }) {
  return async (req, _res, next) => {
    const signedOut = new HttpError(401, 'SIGNED_OUT', 'Please sign in.');
    let claims;
    try {
      claims = jwt.verify(req.cookies?.[COOKIE] || '', config.jwtSecret, { algorithms: ['HS256'] });
    } catch {
      throw signedOut;
    }
    const session = await loadSession(db, claims.sub);
    if (!session || session.version !== claims.v) throw signedOut;
    req.user = session.user;
    req.shop = session.shop;
    next();
  };
}

export function ownerOnly(req, _res, next) {
  if (req.user.role !== 'owner') throw new HttpError(403, 'OWNER_ONLY', 'Only the shop owner can do this.');
  next();
}

export const loginLimit = (config) => rateLimit({
  windowMs: 15 * 60_000, limit: config.authLimit ?? 40, standardHeaders: true, legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ code: 'TOO_MANY', message: 'Too many tries. Wait 15 minutes and try again.' }),
});

/** Checks an email and password in "users" or "admins" and gives back the id. Too many wrong tries lock the account for a while. */
export async function checkLogin(db, table, body) {
  const email = text(body.email, 'Email', { max: 200 }).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const [row] = await db.query(`SELECT id, password_hash, locked_until > NOW() AS locked FROM ${table} WHERE email = $1`, [email]);
  const match = await bcrypt.compare(password, row?.password_hash || DUMMY_HASH);
  if (row?.locked) throw new HttpError(429, 'TOO_MANY', 'Too many tries. Wait 15 minutes and try again.');
  if (!row || !match || !row.password_hash) {
    if (row) {
      await db.query(
        `UPDATE ${table} SET failed_logins = CASE WHEN failed_logins + 1 >= $2 THEN 0 ELSE failed_logins + 1 END,
           locked_until = CASE WHEN failed_logins + 1 >= $2 THEN NOW() + INTERVAL '15 minutes' ELSE locked_until END
         WHERE id = $1`, [row.id, MAX_FAILURES]);
    }
    throw new HttpError(401, 'WRONG_LOGIN', 'The email or password is wrong.');
  }
  await db.query(`UPDATE ${table} SET failed_logins = 0, locked_until = NULL WHERE id = $1`, [row.id]);
  return row.id;
}
/** Changes a password in "users" or "admins", once the current one is confirmed. */
export async function changePassword(db, table, id, body) {
  const [row] = await db.query(`SELECT password_hash FROM ${table} WHERE id = $1`, [id]);
  const current = typeof body.current === 'string' ? body.current : '';
  if (!(await bcrypt.compare(current, row.password_hash))) throw bad('Your current password is wrong.', 'WRONG_PASSWORD');
  const hash = await hashPassword(checkPassword(body.next));
  // A new version signs out every other device.
  await db.query(`UPDATE ${table} SET password_hash = $2, token_version = token_version + 1 WHERE id = $1`, [id, hash]);
}
export const temporaryPassword = () => randomBytes(9).toString('base64url');

/** A shop with its first owner. Used by sign-up and by the admin portal. */
export async function createShop(t, { shopName, name, email, businessType, hash }) {
  const [shop] = await t.query("INSERT INTO shops (name, business_type, tables, plan, paid_until) VALUES ($1, $2, $3, 'trial', $4) RETURNING id",
    [shopName, businessType, BUSINESS[businessType].tables ? '1-10' : '', addDays(today(), TRIAL_DAYS - 1)]);
  const [user] = await t.query(
    `INSERT INTO users (shop_id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, 'owner')
     ON CONFLICT (email) DO NOTHING RETURNING id`, [shop.id, name, email, hash]);
  if (!user) throw emailTaken();
  return { shopId: shop.id, userId: user.id };
}
export function checkBusiness(value = 'other') {
  if (!Object.hasOwn(BUSINESS, value)) throw bad('Choose what kind of business it is.');
  return value;
}
export const newShopFields = (body) => ({
  shopName: text(body.shopName, 'Shop name', { required: true, max: 80 }), name: text(body.name, 'Your name', { required: true, max: 80 }), email: checkEmail(body.email), businessType: checkBusiness(body.businessType),
});

export function authRoutes({ db, config }) {
  const router = Router();
  const cookie = { httpOnly: true, sameSite: 'strict', secure: config.production, path: '/' };
  const limit = loginLimit(config);

  async function startSession(res, userId) {
    const session = await loadSession(db, userId);
    const token = jwt.sign({ v: session.version }, config.jwtSecret, { subject: userId, expiresIn: `${DAYS}d`, algorithm: 'HS256' });
    res.cookie(COOKIE, token, { ...cookie, maxAge: DAYS * 86_400_000 });
    return { user: session.user, shop: session.shop };
  }

  router.post('/register', limit, async (req, res) => {
    const [settings] = await db.query('SELECT allow_signup FROM app_settings');
    if (!config.allowSignup || !settings.allow_signup) throw new HttpError(403, 'SIGNUP_CLOSED', 'New shops cannot sign up here.');
    const fields = newShopFields(req.body);
    const hash = await hashPassword(checkPassword(req.body.password));
    const { userId } = await db.tx((t) => createShop(t, { ...fields, hash }));
    res.status(201).json(await startSession(res, userId));
  });

  router.post('/login', limit, async (req, res) => {
    const id = await checkLogin(db, 'users', req.body);
    const [user] = await db.query('SELECT u.id, u.active, s.active AS shop_active FROM users u JOIN shops s ON s.id = u.shop_id WHERE u.id = $1', [id]);
    if (!user.active) throw new HttpError(403, 'ACCOUNT_OFF', 'This account is switched off. Ask the shop owner.');
    if (!user.shop_active) throw new HttpError(403, 'SHOP_OFF', 'This shop is paused. Contact QuickBill support.');
    res.json(await startSession(res, user.id));
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie(COOKIE, cookie);
    res.json({ ok: true });
  });

  router.get('/me', authenticate({ db, config }), (req, res) => res.json({ user: req.user, shop: req.shop }));

  router.post('/password', limit, authenticate({ db, config }), async (req, res) => {
    await changePassword(db, 'users', req.user.id, req.body);
    res.json(await startSession(res, req.user.id));
  });

  return router;
}
