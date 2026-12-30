// The admin portal's side of the server. Admins see totals per shop, never bills or customers.
import jwt from 'jsonwebtoken';
import { Router } from 'express';
import { PLANS, extend } from '../../client/js/plans.js';
import { changePassword, checkLogin, createShop, hashPassword, loginLimit, newShopFields, temporaryPassword } from '../auth.js';
import { HttpError, bad, date, notFound, number, phone, text, today, upi, uuid } from '../http.js';

const COOKIE = 'qb_admin';
const HOURS = 12;

export function adminRoutes({ db, config }) {
  const router = Router();
  const limit = loginLimit(config);
  const cookie = { httpOnly: true, sameSite: 'strict', secure: config.production, path: '/api/admin' };
  const load = async (id) => (await db.query('SELECT id, email, token_version AS version FROM admins WHERE id = $1', [id]))[0];
  const log = (t, req, action, shopId = null, detail = '') =>
    t.query('INSERT INTO admin_log (admin_email, action, shop_id, detail) VALUES ($1, $2, $3, $4)', [req.admin.email, action, shopId, detail]);

  async function startSession(res, id) {
    const admin = await load(id);
    const token = jwt.sign({ v: admin.version }, config.jwtSecret, { subject: id, audience: 'admin', expiresIn: `${HOURS}h`, algorithm: 'HS256' });
    res.cookie(COOKIE, token, { ...cookie, maxAge: HOURS * 3_600_000 });
    return { admin: { email: admin.email } };
  }

  router.post('/login', limit, async (req, res) => res.json(await startSession(res, await checkLogin(db, 'admins', req.body))));
  router.post('/logout', (_req, res) => {
    res.clearCookie(COOKIE, cookie);
    res.json({ ok: true });
  });

  router.use(async (req, _res, next) => {
    let claims = {};
    try { claims = jwt.verify(req.cookies?.[COOKIE] || '', config.jwtSecret, { algorithms: ['HS256'], audience: 'admin' }); } catch { /* handled below */ }
    const admin = claims.sub && (await load(claims.sub));
    if (!admin || admin.version !== claims.v) throw new HttpError(401, 'SIGNED_OUT', 'Please sign in.');
    req.admin = admin;
    next();
  });

  router.get('/me', (req, res) => res.json({ admin: { email: req.admin.email } }));
  router.post('/password', limit, async (req, res) => {
    await changePassword(db, 'admins', req.admin.id, req.body);
    res.json(await startSession(res, req.admin.id));
  });

  router.get('/shops', async (_req, res) => {
    const [shops, [settings]] = await Promise.all([
      db.query(`SELECT s.id, s.name, s.active, s.business_type AS "businessType", s.created_at AS "createdAt", s.plan, s.paid_until AS "paidUntil",
          (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name, 'email', u.email) ORDER BY u.created_at), '[]'::jsonb) FROM users u WHERE u.shop_id = s.id AND u.role = 'owner') AS owners,
          (SELECT COUNT(*)::int FROM users u WHERE u.shop_id = s.id AND u.role = 'cashier' AND u.active) AS cashiers,
          (SELECT COUNT(*)::int FROM products p WHERE p.shop_id = s.id AND p.active) AS products,
          COALESCE(b.bills, 0) AS bills, COALESCE(b.total, 0) AS total,
          (SELECT MAX(created_at) FROM sales WHERE shop_id = s.id) AS "lastBill"
        FROM shops s LEFT JOIN (
          SELECT shop_id, COUNT(*)::int AS bills, SUM(grand_total) AS total FROM sales
          WHERE status = 'completed' AND created_at > NOW() - INTERVAL '30 days' GROUP BY shop_id) b ON b.shop_id = s.id
        ORDER BY total DESC, s.name`),
      db.query('SELECT allow_signup, pay_upi, pay_phone FROM app_settings'),
    ]);
    // ALLOW_SIGNUP=false on the server wins over the switch in the portal.
    res.json({ shops, signup: { open: config.allowSignup && settings.allow_signup, locked: !config.allowSignup }, pay: { upiId: settings.pay_upi, phone: settings.pay_phone } });
  });

  router.post('/shops', async (req, res) => {
    const fields = newShopFields(req.body);
    const password = temporaryPassword();
    const hash = await hashPassword(password);
    const id = await db.tx(async (t) => {
      const { shopId } = await createShop(t, { ...fields, hash });
      await log(t, req, 'shop_added', shopId, fields.email);
      return shopId;
    });
    res.status(201).json({ id, email: fields.email, password });
  });

  router.patch('/shops/:id', async (req, res) => {
    const id = uuid(req.params.id, 'Shop');
    const { active } = req.body;
    if (typeof active !== 'boolean') throw bad('Say whether the shop is active.');
    await db.tx(async (t) => {
      const [shop] = await t.query('UPDATE shops SET active = $2 WHERE id = $1 RETURNING id', [id, active]);
      if (!shop) throw notFound('Shop');
      await log(t, req, active ? 'shop_resumed' : 'shop_paused', id);
    });
    res.json({ ok: true });
  });

  router.get('/shops/:id/payments', async (req, res) => {
    res.json({ payments: await db.query(`SELECT id, plan, amount, paid_until AS "paidUntil", note, admin_email AS admin, created_at AS at
      FROM shop_payments WHERE shop_id = $1 ORDER BY created_at DESC LIMIT 50`, [uuid(req.params.id, 'Shop')]) });
  });

  /** The shop has paid: its plan runs on from the last day it had. */
  router.post('/shops/:id/payments', async (req, res) => {
    const id = uuid(req.params.id, 'Shop');
    const { plan } = req.body;
    if (!Object.hasOwn(PLANS, plan)) throw bad('Choose a plan.');
    const amount = number(req.body.amount, 'Amount', { max: 999_999 });
    const note = text(req.body.note, 'Note', { max: 120 });
    const paidUntil = await db.tx(async (t) => {
      const [shop] = await t.query('SELECT paid_until FROM shops WHERE id = $1 FOR UPDATE', [id]);
      if (!shop) throw notFound('Shop');
      const until = extend(shop.paid_until, PLANS[plan].months, today());
      await t.query('UPDATE shops SET plan = $2, paid_until = $3 WHERE id = $1', [id, plan, until]);
      await t.query('INSERT INTO shop_payments (shop_id, plan, amount, paid_until, note, admin_email) VALUES ($1, $2, $3, $4, $5, $6)', [id, plan, amount, until, note, req.admin.email]);
      await log(t, req, 'payment_added', id, `₹${amount}, until ${until}`);
      return until;
    });
    res.status(201).json({ paidUntil });
  });

  /** Puts a mistake right, gives extra days, or makes a shop free (no end date). */
  router.put('/shops/:id/plan', async (req, res) => {
    const id = uuid(req.params.id, 'Shop');
    const until = req.body.paidUntil === null ? null : date(req.body.paidUntil, 'Last day');
    await db.tx(async (t) => {
      const [shop] = await t.query(`UPDATE shops SET paid_until = $2::date, plan = CASE WHEN $2::date IS NULL THEN 'free' WHEN plan = 'free' THEN 'trial' ELSE plan END
        WHERE id = $1 RETURNING id`, [id, until]);
      if (!shop) throw notFound('Shop');
      await log(t, req, 'plan_changed', id, until ? `until ${until}` : 'free of charge');
    });
    res.json({ ok: true });
  });

  router.put('/pay', async (req, res) => {
    const [upiId, number_] = [upi(req.body.upiId), phone(req.body.phone)];
    await db.tx(async (t) => {
      await t.query('UPDATE app_settings SET pay_upi = $1, pay_phone = $2', [upiId, number_]);
      await log(t, req, 'pay_changed', null, upiId);
    });
    res.json({ ok: true });
  });

  router.post('/owners/:id/password', async (req, res) => {
    const id = uuid(req.params.id, 'Owner');
    const password = temporaryPassword();
    const hash = await hashPassword(password);
    const email = await db.tx(async (t) => {
      const [owner] = await t.query(
        `UPDATE users SET password_hash = $2, token_version = token_version + 1, failed_logins = 0, locked_until = NULL, active = TRUE
         WHERE id = $1 AND role = 'owner' RETURNING email, shop_id`, [id, hash]);
      if (!owner) throw notFound('Owner');
      await log(t, req, 'password_reset', owner.shop_id, owner.email);
      return owner.email;
    });
    res.json({ email, password });
  });

  router.put('/signup', async (req, res) => {
    const { open } = req.body;
    if (typeof open !== 'boolean') throw bad('Say whether sign-up is open.');
    if (!config.allowSignup) throw bad('Sign-up is switched off on the server (ALLOW_SIGNUP).');
    await db.tx(async (t) => {
      await t.query('UPDATE app_settings SET allow_signup = $1', [open]);
      await log(t, req, open ? 'signup_opened' : 'signup_closed');
    });
    res.json({ ok: true });
  });

  router.get('/log', async (_req, res) => {
    res.json({ log: await db.query(`SELECT l.id, l.admin_email AS admin, l.action, l.detail, l.created_at AS at, s.name AS shop
      FROM admin_log l LEFT JOIN shops s ON s.id = l.shop_id ORDER BY l.created_at DESC LIMIT 50`) });
  });

  return router;
}
