// Bills that are still open: tables, takeaways and bills put aside. Shared by all devices of a shop.
import { Router } from 'express';
import { HttpError, bad, isUuid, number, text, uuid } from '../http.js';

const KINDS = ['table', 'takeaway', 'delivery', 'held'];
const view = (r) => ({ id: r.id, kind: r.kind, label: r.label, ...r.body, version: r.version, changes: r.changes, by: r.updated_by, createdAt: r.created_at });

function readBody(b) {
  if (!Array.isArray(b.lines) || b.lines.length > 300) throw bad('An open bill can have 300 different items at most.');
  const lines = b.lines.map((l) => {
    if (!isUuid(l?.productId)) throw bad('One of the items is not a known product.');
    return { productId: l.productId, quantity: number(l.quantity, 'Quantity', { max: 99_999, decimals: 3 }), sent: number(l.sent, 'Sent', { max: 99_999, decimals: 3, fallback: 0 }), note: text(l.note, 'Note', { max: 80 }) };
  });
  return { lines, discount: number(b.discount, 'Discount', { fallback: 0 }), customerId: b.customerId ? uuid(b.customerId, 'Customer') : null };
}

export function openBillRoutes({ db }) {
  const router = Router();
  const taken = (row) => new HttpError(409, 'TABLE_TAKEN', 'This table already has a bill.', { open: view(row) });
  const byLabel = async (q, shopId, label) => (await q.query("SELECT * FROM open_bills WHERE shop_id = $1 AND kind = 'table' AND label = $2", [shopId, label]))[0];

  router.get('/', async (req, res) => {
    res.json({ open: (await db.query('SELECT * FROM open_bills WHERE shop_id = $1 ORDER BY created_at LIMIT 500', [req.shop.id])).map(view) });
  });

  /** Saves a bill if the device knew its latest version. If not, the answer holds the newer one, to merge with. */
  router.put('/:id', async (req, res) => {
    const id = uuid(req.params.id, 'Bill');
    const { kind } = req.body;
    if (!KINDS.includes(kind)) throw bad('Unknown kind of bill.');
    const label = text(req.body.label, 'Name', { required: true, max: 40 });
    const change = uuid(req.body.change, 'Change');
    const version = number(req.body.version, 'Version', { decimals: 0, fallback: 0 });
    const values = [req.shop.id, id, kind, label, JSON.stringify(readBody(req.body)), req.user.name];
    try {
      const row = await db.tx(async (t) => {
        if (version) {
          const [saved] = await t.query(
            `UPDATE open_bills SET kind = $3, label = $4, body = $5::jsonb, updated_by = $6, updated_at = NOW(), version = version + 1,
               changes = CASE WHEN jsonb_array_length(changes) >= 20 THEN changes - 0 ELSE changes END || to_jsonb($7::text)
             WHERE shop_id = $1 AND id = $2 AND version = $8 RETURNING *`, [...values, change, version]);
          if (saved) return saved;
        } else {
          // Waits for a payment that is being saved, so a paid bill cannot open again.
          await t.query('SELECT id FROM shops WHERE id = $1 FOR SHARE', [req.shop.id]);
          const [paid] = await t.query('SELECT id FROM sales WHERE shop_id = $1 AND client_id = $2', [req.shop.id, id]);
          const [saved] = paid ? [] : await t.query(
            `INSERT INTO open_bills (shop_id, id, kind, label, body, updated_by, changes) VALUES ($1, $2, $3, $4, $5::jsonb, $6, jsonb_build_array($7::text))
             ON CONFLICT DO NOTHING RETURNING *`, [...values, change]);
          if (saved) return saved;
        }
        const [now] = await t.query('SELECT * FROM open_bills WHERE shop_id = $1 AND id = $2', [req.shop.id, id]);
        if (now) throw new HttpError(409, 'STALE', 'Somebody else changed this bill.', { open: view(now) });
        const other = !version && kind === 'table' && (await byLabel(t, req.shop.id, label));
        if (other) throw taken(other);
        throw new HttpError(409, 'BILL_CLOSED', 'This bill was already paid or closed.');
      });
      res.json({ open: view(row) });
    } catch (err) {
      const other = err.code === '23505' && (await byLabel(db, req.shop.id, label));
      throw other ? taken(other) : err;
    }
  });

  router.delete('/:id', async (req, res) => {
    await db.query('DELETE FROM open_bills WHERE shop_id = $1 AND id = $2', [req.shop.id, uuid(req.params.id, 'Bill')]);
    res.json({ ok: true });
  });

  return router;
}
