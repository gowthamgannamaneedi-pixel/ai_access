import { Router } from 'express';
import { ownerOnly } from '../auth.js';
import { IN_RANGE, date, notFound, number, range, text, today, uuid } from '../http.js';

const round = (n) => Math.round((Number(n) || 0) * 100) / 100;
const DAY = 86_400_000;

export function reportRoutes({ db }) {
  const router = Router();
  router.use(ownerOnly);

  router.get('/reports', async (req, res) => {
    const { from, to } = range(req.query);
    const args = [req.shop.id, from, to];
    const live = `shop_id = $1 AND status = 'completed' AND ${IN_RANGE('created_at', 2, 3)}`;
    const [[totals], methods, days, items, gst, [spent], [cancelled], [dues]] = await Promise.all([
      db.query(`SELECT COUNT(*)::int AS bills, COALESCE(SUM(grand_total), 0) AS total, COALESCE(SUM(taxable), 0) AS taxable,
                  COALESCE(SUM(cgst), 0) AS cgst, COALESCE(SUM(sgst), 0) AS sgst, COALESCE(SUM(discount), 0) AS discount, COALESCE(SUM(cost_total), 0) AS cost,
                  COUNT(*) FILTER (WHERE cost_total IS NULL)::int AS "billsWithoutCost" FROM sales WHERE ${live}`, args),
      db.query(`SELECT p->>'method' AS method, SUM((p->>'amount')::numeric) AS amount FROM sales, jsonb_array_elements(COALESCE(payments, '[]'::jsonb)) p
                WHERE ${live} GROUP BY 1`, args),
      db.query(`SELECT TO_CHAR(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day, SUM(grand_total) AS total, COUNT(*)::int AS bills
                FROM sales WHERE ${live} GROUP BY 1`, args),
      db.query(`SELECT i->>'name' AS name, SUM((i->>'quantity')::numeric) AS quantity, SUM(COALESCE(i->>'total', '0')::numeric - COALESCE(i->>'discount', '0')::numeric) AS total
                FROM sales, jsonb_array_elements(items) i WHERE ${live} GROUP BY 1 ORDER BY total DESC LIMIT 10`, args),
      db.query(`SELECT (l->>'rate')::numeric AS rate, SUM((l->>'taxable')::numeric) AS taxable, SUM((l->>'cgst')::numeric) AS cgst, SUM((l->>'sgst')::numeric) AS sgst
                FROM sales, jsonb_array_elements(tax_lines) l WHERE ${live} GROUP BY 1 ORDER BY 1`, args),
      db.query('SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE shop_id = $1 AND expense_date BETWEEN $2::date AND $3::date', args),
      db.query(`SELECT COUNT(*)::int AS bills, COALESCE(SUM(grand_total), 0) AS total FROM sales WHERE shop_id = $1 AND status = 'cancelled' AND ${IN_RANGE('created_at', 2, 3)}`, args),
      db.query('SELECT COALESCE(SUM(balance), 0) AS total, COUNT(*)::int AS customers FROM customers WHERE shop_id = $1 AND balance > 0', [req.shop.id]),
    ]);

    // Days without sales count as zero. They are never filled in with anything else.
    const byDay = new Map(days.map((d) => [d.day, d]));
    const series = [];
    for (let at = Date.parse(from); at <= Date.parse(to) && series.length < 366; at += DAY) {
      const day = new Date(at).toISOString().slice(0, 10);
      series.push({ day, total: round(byDay.get(day)?.total), bills: byDay.get(day)?.bills || 0 });
    }
    const gross = totals.taxable - totals.cost;
    res.json({
      from, to, bills: totals.bills, total: round(totals.total), netSales: round(totals.taxable), tax: round(totals.cgst + totals.sgst),
      discount: round(totals.discount), cost: round(totals.cost), billsWithoutCost: totals.billsWithoutCost,
      grossProfit: round(gross), expenses: round(spent.total), profit: round(gross - spent.total),
      methods, days: series, topProducts: items, gst, cancelled, dues,
    });
  });

  /** What to reorder and what is not selling, from the last 30 days of real bills. */
  router.get('/reports/stock', async (req, res) => {
    const rows = await db.query(
      `WITH sold AS (
         SELECT i->>'productId' AS id, SUM((i->>'quantity')::numeric) FILTER (WHERE s.created_at > NOW() - INTERVAL '30 days') AS recent, MAX(s.created_at) AS last_sold
         FROM sales s, jsonb_array_elements(s.items) i WHERE s.shop_id = $1 AND s.status = 'completed' GROUP BY 1)
       SELECT p.id, p.name, p.unit, p.stock_quantity AS stock, p.min_stock_threshold AS "minStock", p.cost_price AS cost, p.created_at AS added,
              COALESCE(sold.recent, 0) AS recent, sold.last_sold AS "lastSold"
       FROM products p LEFT JOIN sold ON sold.id = p.id::text WHERE p.shop_id = $1 AND p.active AND p.track_stock`, [req.shop.id]);
    const now = Date.now();
    const list = rows.map((p) => {
      const known = Math.min(30, Math.max(1, (now - new Date(p.added)) / DAY));
      const perDay = p.recent / known;
      return { ...p, perDay: round(perDay), daysLeft: perDay > 0 ? Math.max(0, Math.floor(p.stock / perDay)) : null, idleDays: Math.floor((now - new Date(p.lastSold || p.added)) / DAY) };
    });
    res.json({
      reorder: list.filter((p) => p.stock <= p.minStock || (p.daysLeft !== null && p.daysLeft <= 7))
        .sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999) || a.stock - b.stock).slice(0, 50)
        .map((p) => ({ id: p.id, name: p.name, unit: p.unit, stock: p.stock, perDay: p.perDay, daysLeft: p.daysLeft })),
      idle: list.filter((p) => p.stock > 0 && p.idleDays >= 30).sort((a, b) => b.stock * (b.cost || 0) - a.stock * (a.cost || 0)).slice(0, 20)
        .map((p) => ({ id: p.id, name: p.name, unit: p.unit, stock: p.stock, idleDays: p.idleDays, value: round(p.stock * (p.cost || 0)) })),
    });
  });

  router.get('/expenses', async (req, res) => {
    const { from, to } = range(req.query);
    res.json({
      expenses: await db.query(`SELECT id, title, amount, category, expense_date AS date FROM expenses
        WHERE shop_id = $1 AND expense_date BETWEEN $2::date AND $3::date ORDER BY expense_date DESC, created_at DESC`, [req.shop.id, from, to]),
    });
  });
  router.post('/expenses', async (req, res) => {
    const [expense] = await db.query(
      'INSERT INTO expenses (shop_id, title, amount, category, expense_date) VALUES ($1, $2, $3, $4, $5) RETURNING id, title, amount, category, expense_date AS date',
      [req.shop.id, text(req.body.title, 'What it was for', { required: true }), number(req.body.amount, 'Amount', { min: 0.01 }),
        text(req.body.category, 'Category', { max: 40 }) || 'General', date(req.body.date, 'Date', today())]);
    res.status(201).json({ expense });
  });
  router.delete('/expenses/:id', async (req, res) => {
    const rows = await db.query('DELETE FROM expenses WHERE id = $1 AND shop_id = $2 RETURNING id', [uuid(req.params.id, 'Expense'), req.shop.id]);
    if (!rows.length) throw notFound('Expense');
    res.json({ ok: true });
  });

  return router;
}
