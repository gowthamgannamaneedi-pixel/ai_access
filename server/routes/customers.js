import { Router } from 'express';
import { toPaise } from '../../client/js/bill.js';
import { HttpError, bad, notFound, number, phone, text, uuid } from '../http.js';

const view = (c) => ({ id: c.id, name: c.name, phone: c.phone || '', balance: c.balance });

/** Changes a balance and writes the matching ledger line. Call inside a transaction. */
export async function postToLedger(t, { shopId, customerId, saleId = null, kind, method = null, amount, note = '', by }) {
  const signed = kind === 'credit' ? amount : -amount;
  const [customer] = await t.query(
    'UPDATE customers SET balance = balance + $3::numeric WHERE id = $1 AND shop_id = $2 RETURNING *', [customerId, shopId, signed]);
  if (!customer) throw notFound('Customer');
  await t.query(
    `INSERT INTO customer_ledger (shop_id, customer_id, sale_id, kind, method, amount, balance_after, note, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`, [shopId, customerId, saleId, kind, method, amount, customer.balance, note, by]);
  return customer;
}

export function customerRoutes({ db }) {
  const router = Router();
  const taken = (err) => (err.code === '23505' ? new HttpError(409, 'PHONE_TAKEN', 'Another customer already has this phone number.') : err);

  router.get('/', async (req, res) => {
    const rows = await db.query('SELECT * FROM customers WHERE shop_id = $1 ORDER BY balance DESC, name', [req.shop.id]);
    res.json({ customers: rows.map(view) });
  });

  router.post('/', async (req, res) => {
    const [row] = await db.query('INSERT INTO customers (shop_id, name, phone) VALUES ($1, $2, $3) RETURNING *',
      [req.shop.id, text(req.body.name, 'Name', { required: true, max: 80 }), phone(req.body.phone) || null]).catch((err) => { throw taken(err); });
    res.status(201).json({ customer: view(row) });
  });

  router.put('/:id', async (req, res) => {
    const [row] = await db.query('UPDATE customers SET name = $3, phone = $4 WHERE id = $1 AND shop_id = $2 RETURNING *',
      [uuid(req.params.id, 'Customer'), req.shop.id, text(req.body.name, 'Name', { required: true, max: 80 }), phone(req.body.phone) || null])
      .catch((err) => { throw taken(err); });
    if (!row) throw notFound('Customer');
    res.json({ customer: view(row) });
  });

  router.get('/:id', async (req, res) => {
    const id = uuid(req.params.id, 'Customer');
    const [row] = await db.query('SELECT * FROM customers WHERE id = $1 AND shop_id = $2', [id, req.shop.id]);
    if (!row) throw notFound('Customer');
    const entries = await db.query(
      `SELECT l.id, l.kind, l.method, l.amount, l.balance_after AS "balanceAfter", l.note, l.created_at AS "createdAt", s.invoice_no AS "invoiceNo"
       FROM customer_ledger l LEFT JOIN sales s ON s.id = l.sale_id WHERE l.customer_id = $1 ORDER BY l.created_at DESC, l.id LIMIT 200`, [id]);
    res.json({ customer: view(row), entries });
  });

  router.post('/:id/payments', async (req, res) => {
    const id = uuid(req.params.id, 'Customer');
    const amount = number(req.body.amount, 'Amount', { min: 0.01 });
    const method = ['cash', 'upi', 'card'].includes(req.body.method) ? req.body.method : 'cash';
    const customer = await db.tx(async (t) => {
      const [before] = await t.query('SELECT balance FROM customers WHERE id = $1 AND shop_id = $2 FOR UPDATE', [id, req.shop.id]);
      if (!before) throw notFound('Customer');
      if (toPaise(amount) > toPaise(before.balance)) throw bad(`That is more than the ₹${before.balance.toFixed(2)} they owe.`, 'OVERPAID');
      return postToLedger(t, { shopId: req.shop.id, customerId: id, kind: 'payment', method, amount, note: text(req.body.note, 'Note'), by: req.user.name });
    });
    res.status(201).json({ customer: view(customer) });
  });

  return router;
}
