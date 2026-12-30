import { Router } from 'express';
import { checkPayments, computeBill, toPaise } from '../../client/js/bill.js';
import { planState } from '../../client/js/plans.js';
import { ownerOnly } from '../auth.js';
import { HttpError, IN_RANGE, bad, isUuid, notFound, number, range, text, today, uuid } from '../http.js';
import { postToLedger } from './customers.js';

const MAX_OFFLINE_AGE = 30 * 86_400_000;

export const saleView = (s) => ({
  id: s.id, clientId: s.client_id, invoiceNo: s.invoice_no, offlineRef: s.offline_ref, status: s.status, createdAt: s.created_at,
  items: s.items.map(({ costPrice, ...item }) => item),
  subtotal: s.subtotal, discount: s.discount ?? 0, taxable: s.taxable, cgst: s.cgst, sgst: s.sgst, roundOff: s.round_off,
  grandTotal: s.grand_total, taxLines: s.tax_lines, payments: s.payments || [], customer: s.customer?.name ? s.customer : null,
  customerId: s.customer_id, cashier: s.cashier_name, orderLabel: s.order_label,
});

/** Indian financial years run from April to March: 26-27. */
export function financialYear(at = new Date()) {
  const [year, month] = today(at).split('-').map(Number);
  const start = month >= 4 ? year : year - 1;
  return `${String(start % 100).padStart(2, '0')}-${String((start + 1) % 100).padStart(2, '0')}`;
}

function readItems(items) {
  if (!Array.isArray(items) || !items.length) throw bad('The bill is empty.', 'EMPTY_BILL');
  if (items.length > 300) throw bad('A bill can have 300 different items at most.');
  const seen = new Map();
  for (const item of items) {
    if (!isUuid(item?.productId)) throw bad('One of the items is not a known product.');
    const quantity = number(item.quantity, 'Quantity', { min: 0.001, max: 99_999, decimals: 3 });
    const known = seen.get(item.productId);
    if (known) known.quantity = Number((known.quantity + quantity).toFixed(3));
    else seen.set(item.productId, { ...item, quantity });
  }
  return [...seen.values()];
}

export function saleRoutes({ db }) {
  const router = Router();

  /**
   * Makes a bill. The server works out the money itself and refuses a total that differs.
   * Offline bills are different: the customer has already paid, so what was charged stands.
   */
  router.post('/', async (req, res) => {
    const b = req.body;
    if (!isUuid(b.clientId)) throw bad('The bill has no id.');
    const wanted = readItems(b.items);
    const offline = b.offline === true;

    const { sale, created } = await db.tx(async (t) => {
      // Locking the shop makes its bills take turns, so numbers and stock cannot clash.
      const [shop] = await t.query('SELECT * FROM shops WHERE id = $1 FOR UPDATE', [req.shop.id]);
      const [existing] = await t.query('SELECT * FROM sales WHERE shop_id = $1 AND client_id = $2', [shop.id, b.clientId]);
      if (existing) return { sale: existing, created: false };
      // An offline bill was already paid by the customer, so it is saved whatever the plan says.
      if (!offline && planState(req.shop, today()).state === 'ended') {
        throw new HttpError(402, 'PLAN_ENDED', 'Your QuickBill plan has ended. Renew it to make new bills. Your old bills and data are safe.');
      }

      if (b.openVersion && !offline) {
        // Another device may have added something that this one has not shown yet.
        const [open] = await t.query('SELECT version FROM open_bills WHERE shop_id = $1 AND id = $2 FOR UPDATE', [shop.id, b.clientId]);
        if (open?.version !== b.openVersion) throw new HttpError(409, 'BILL_CHANGED', 'Somebody else changed this bill. Check it and try again.');
      }

      const rows = await t.query('SELECT * FROM products WHERE shop_id = $1 AND id = ANY($2::uuid[]) FOR UPDATE', [shop.id, wanted.map((i) => i.productId)]);
      const products = new Map(rows.map((p) => [p.id, p]));
      const short = [];
      const items = wanted.map((item) => {
        const p = products.get(item.productId);
        if (!p || (!p.active && !offline)) throw new HttpError(409, 'PRODUCT_GONE', 'A product on this bill was deleted. Remove it and try again.');
        if (p.track_stock && p.stock_quantity < item.quantity) short.push({ productId: p.id, name: p.name, stock: p.stock_quantity });
        return {
          productId: p.id, barcode: p.barcode || '', name: offline ? text(item.name, 'Item name') || p.name : p.name, unit: p.unit || 'pcs', hsn: p.hsn,
          price: offline ? number(item.price, 'Price') : p.price, gstRate: offline ? number(item.gstRate, 'GST rate', { max: 40, fallback: 0 }) : p.gst_rate,
          quantity: item.quantity, costPrice: p.cost_price ?? 0, ...(!p.track_stock && { untracked: true }),
        };
      });
      if (short.length && !offline && b.sellAnyway !== true) {
        throw new HttpError(409, 'OUT_OF_STOCK', `Not enough stock: ${short.map((s) => `${s.name} (${s.stock} left)`).join(', ')}.`, { short });
      }

      const rules = offline && b.rules ? b.rules : { chargeGst: Boolean(shop.gstin), pricesIncludeTax: shop.prices_include_tax, roundToRupee: shop.round_to_rupee };
      const bill = computeBill({
        items, discount: number(b.discount, 'Discount', { fallback: 0 }),
        chargeGst: Boolean(rules.chargeGst), pricesIncludeTax: Boolean(rules.pricesIncludeTax), roundToRupee: Boolean(rules.roundToRupee),
      });
      if (toPaise(bill.grandTotal) !== toPaise(b.expectedTotal)) {
        throw new HttpError(409, 'PRICE_CHANGED', 'Prices have changed since this bill was started. Check the new total.');
      }
      const payments = checkPayments(b.payments, bill.grandTotal);
      const credit = payments.filter((p) => p.method === 'credit').reduce((sum, p) => sum + toPaise(p.amount), 0) / 100;

      let customer = null;
      if (b.customerId) {
        [customer] = await t.query('SELECT * FROM customers WHERE id = $1 AND shop_id = $2', [uuid(b.customerId, 'Customer'), shop.id]);
        if (!customer) throw notFound('Customer');
      }
      if (credit && !customer) throw bad('Choose the customer who will pay later.', 'CREDIT_NEEDS_CUSTOMER');

      let createdAt = new Date();
      if (offline) {
        const at = new Date(b.createdAt);
        if (at <= createdAt && createdAt - at < MAX_OFFLINE_AGE) createdAt = at;
      }
      const year = financialYear(createdAt);
      // A late offline bill must not send the counter back to last year.
      const seq = shop.invoice_fy >= year ? shop.invoice_seq + 1 : 1;
      const billYear = shop.invoice_fy > year ? shop.invoice_fy : year;
      await t.query('UPDATE shops SET invoice_fy = $2, invoice_seq = $3 WHERE id = $1', [shop.id, billYear, seq]);
      const invoiceNo = `${shop.invoice_prefix}/${billYear}/${String(seq).padStart(4, '0')}`;

      const saved = items.map((item, i) => ({ ...item, ...bill.lines[i], total: bill.lines[i].gross }));
      const cost = items.reduce((sum, i) => sum + Math.round(toPaise(i.costPrice) * i.quantity), 0) / 100;
      const [sale] = await t.query(
        `INSERT INTO sales (shop_id, client_id, invoice_no, items, subtotal, discount, taxable, cgst, sgst, tax, round_off, grand_total, tax_lines,
           payments, payment_method, customer, customer_id, cashier_name, cashier_id, cost_total, offline_ref, created_at, order_label)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23) RETURNING *`,
        [shop.id, b.clientId, invoiceNo, JSON.stringify(saved), bill.subtotal, bill.discount, bill.taxable, bill.cgst, bill.sgst, bill.tax, bill.roundOff,
          bill.grandTotal, JSON.stringify(bill.taxLines), JSON.stringify(payments), payments.length > 1 ? 'split' : payments[0]?.method || 'cash',
          JSON.stringify(customer ? { name: customer.name, phone: customer.phone || '' } : {}), customer?.id ?? null, req.user.name, req.user.id, cost,
          offline ? text(b.offlineRef, 'Reference', { max: 20 }) : null, createdAt.toISOString(), text(b.orderLabel, 'Order', { max: 60 })]);
      await t.query('DELETE FROM open_bills WHERE shop_id = $1 AND id = $2', [shop.id, b.clientId]);
      for (const item of items.filter((i) => !i.untracked)) {
        await t.query('UPDATE products SET stock_quantity = stock_quantity - $2::numeric WHERE id = $1', [item.productId, item.quantity]);
      }
      if (credit) await postToLedger(t, { shopId: shop.id, customerId: customer.id, saleId: sale.id, kind: 'credit', amount: credit, by: req.user.name });
      return { sale, created: true };
    });
    res.status(created ? 201 : 200).json({ sale: saleView(sale) });
  });

  router.get('/', async (req, res) => {
    const { from, to } = range(req.query);
    const search = text(req.query.q, 'Search', { max: 60 }).toLowerCase();
    const rows = await db.query(
      `SELECT * FROM sales WHERE shop_id = $1 AND ${IN_RANGE('created_at', 2, 3)}
         AND ($4::text = '' OR POSITION($4::text IN LOWER(CONCAT_WS(' ', invoice_no, offline_ref, customer->>'name', customer->>'phone'))) > 0)
       ORDER BY created_at DESC LIMIT 501`, [req.shop.id, from, to, search]);
    res.json({ sales: rows.slice(0, 500).map(saleView), more: rows.length > 500 });
  });

  router.get('/:id', async (req, res) => {
    const [row] = await db.query('SELECT * FROM sales WHERE id = $1 AND shop_id = $2', [uuid(req.params.id, 'Bill'), req.shop.id]);
    if (!row) throw notFound('Bill');
    res.json({ sale: saleView(row) });
  });

  /** Cancels a bill: stock goes back and any credit is taken off the customer. */
  router.post('/:id/cancel', ownerOnly, async (req, res) => {
    const id = uuid(req.params.id, 'Bill');
    const sale = await db.tx(async (t) => {
      await t.query('SELECT id FROM shops WHERE id = $1 FOR UPDATE', [req.shop.id]);
      const [row] = await t.query(
        `UPDATE sales SET status = 'cancelled', cancelled_at = NOW(), cancelled_by = $3
         WHERE id = $1 AND shop_id = $2 AND status = 'completed' RETURNING *`, [id, req.shop.id, req.user.name]);
      if (!row) {
        const [found] = await t.query('SELECT id FROM sales WHERE id = $1 AND shop_id = $2', [id, req.shop.id]);
        throw found ? new HttpError(409, 'ALREADY_CANCELLED', 'This bill is already cancelled.') : notFound('Bill');
      }
      for (const item of row.items.filter((i) => !i.untracked)) {
        // Version 1 bills only know the barcode.
        if (item.productId) {
          await t.query('UPDATE products SET stock_quantity = stock_quantity + $3::numeric WHERE id = $1 AND shop_id = $2', [item.productId, req.shop.id, item.quantity]);
        } else if (item.barcode) {
          await t.query('UPDATE products SET stock_quantity = stock_quantity + $3::numeric WHERE barcode = $1 AND shop_id = $2 AND active', [String(item.barcode), req.shop.id, Number(item.quantity) || 0]);
        }
      }
      const credit = (row.payments || []).filter((p) => p.method === 'credit').reduce((sum, p) => sum + toPaise(p.amount), 0) / 100;
      if (credit) await postToLedger(t, { shopId: req.shop.id, customerId: row.customer_id, saleId: row.id, kind: 'cancelled', amount: credit, by: req.user.name });
      return row;
    });
    res.json({ sale: saleView(sale) });
  });

  return router;
}
