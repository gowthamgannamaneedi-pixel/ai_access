import { Router } from 'express';
import { checkBusiness, checkEmail, checkPassword, emailTaken, hashPassword, loadSession, ownerOnly } from '../auth.js';
import { bad, notFound, phone, text, upi, uuid } from '../http.js';

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export function shopRoutes({ db }) {
  const router = Router();
  router.use(ownerOnly);

  router.put('/', async (req, res) => {
    const b = req.body;
    const gstin = text(b.gstin, 'GSTIN', { max: 15 }).toUpperCase();
    if (gstin && !GSTIN.test(gstin)) throw bad('That GSTIN is not valid. It has 15 letters and digits, such as 36ABCDE1234F1Z5.');
    const upiId = upi(b.upiId);
    const prefix = text(b.invoicePrefix, 'Bill number prefix', { required: true, max: 4 }).toUpperCase();
    if (!/^[A-Z0-9]+$/.test(prefix)) throw bad('The bill number prefix can only have letters and digits.');
    await db.query(
      `UPDATE shops SET name = $2, address = $3, phone = $4, gstin = $5, upi_id = $6, receipt_note = $7,
         prices_include_tax = $8, round_to_rupee = $9, invoice_prefix = $10,
         business_type = $11, tables = $12 WHERE id = $1`,
      [req.shop.id, text(b.name, 'Shop name', { required: true, max: 80 }), text(b.address, 'Address', { max: 200 }), phone(b.phone),
        gstin, upiId, text(b.receiptNote, 'Receipt note', { max: 160 }), b.pricesIncludeTax !== false, b.roundToRupee !== false, prefix,
        checkBusiness(b.businessType ?? req.shop.businessType), text(b.tables ?? req.shop.tables, 'Tables', { max: 300 })]);
    res.json({ shop: (await loadSession(db, req.user.id)).shop });
  });

  /** The shop's own plan, and where to pay for the next one. */
  router.get('/plan', async (req, res) => {
    const [[pay], payments] = await Promise.all([
      db.query('SELECT pay_upi AS "upiId", pay_phone AS phone FROM app_settings'),
      db.query('SELECT id, plan, amount, paid_until AS "paidUntil", created_at AS at FROM shop_payments WHERE shop_id = $1 ORDER BY created_at DESC LIMIT 20', [req.shop.id]),
    ]);
    res.json({ shop: req.shop, pay, payments });
  });

  router.get('/staff', async (req, res) => {
    res.json({ staff: await db.query('SELECT id, name, email, role, active FROM users WHERE shop_id = $1 ORDER BY role DESC, name', [req.shop.id]) });
  });

  router.post('/staff', async (req, res) => {
    const name = text(req.body.name, 'Name', { required: true, max: 80 });
    const email = checkEmail(req.body.email);
    const hash = await hashPassword(checkPassword(req.body.password));
    const [person] = await db.query(
      `INSERT INTO users (shop_id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, 'cashier')
       ON CONFLICT (email) DO NOTHING RETURNING id, name, email, role, active`, [req.shop.id, name, email, hash]);
    if (!person) throw emailTaken();
    res.status(201).json({ person });
  });

  router.patch('/staff/:id', async (req, res) => {
    const id = uuid(req.params.id, 'Staff member');
    if (id === req.user.id) throw bad('Change your own login under "Your password".');
    const hash = req.body.password ? await hashPassword(checkPassword(req.body.password)) : null;
    const active = typeof req.body.active === 'boolean' ? req.body.active : null;
    const [person] = await db.query(
      `UPDATE users SET active = COALESCE($3::boolean, active), password_hash = COALESCE($4::text, password_hash),
         token_version = token_version + 1, failed_logins = 0, locked_until = NULL
       WHERE id = $1 AND shop_id = $2 AND role = 'cashier' RETURNING id, name, email, role, active`, [id, req.shop.id, active, hash]);
    if (!person) throw notFound('Staff member');
    res.json({ person });
  });

  router.get('/backup', async (req, res) => {
    const all = (table) => db.query(`SELECT * FROM ${table} WHERE shop_id = $1`, [req.shop.id]);
    const [products, customers, ledger, sales, expenses, openBills] = await Promise.all(
      ['products', 'customers', 'customer_ledger', 'sales', 'expenses', 'open_bills'].map(all));
    res.json({ app: 'QuickBill POS', version: 2, madeAt: new Date().toISOString(), shop: req.shop, products, customers, ledger, sales, expenses, openBills });
  });

  return router;
}
