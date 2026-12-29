import { Router } from 'express';
import { GST_RATES } from '../../client/js/bill.js';
import { ownerOnly } from '../auth.js';
import { HttpError, bad, date, notFound, number, text, uuid } from '../http.js';
import { byBarcode, findPhotos } from '../photos.js';

// A saved photo is sent by its own address, once, instead of inside every product list.
// The v= part changes with the photo, so devices can keep it for good.
export const PHOTO_URL = `CASE WHEN image_url LIKE 'data:%' THEN '/api/products/' || id || '/photo?v=' || LEFT(MD5(image_url), 8) ELSE image_url END AS image_url`;
const COLUMNS = `id, sku, barcode, name, category, price, cost_price, stock_quantity, min_stock_threshold,
  expiry_date, unit, ${PHOTO_URL}, gst_rate, hsn, created_at, track_stock, image_credit`;

const view = (p, user) => ({
  id: p.id, sku: p.sku || '', barcode: p.barcode || '', name: p.name, category: p.category || 'General', price: p.price,
  // What the shop paid is the owner's business.
  ...(user.role === 'owner' && { costPrice: p.cost_price ?? 0 }),
  stock: p.stock_quantity, minStock: p.min_stock_threshold ?? 0, expiryDate: p.expiry_date, unit: p.unit || 'pcs',
  imageUrl: p.image_url || '', gstRate: p.gst_rate, hsn: p.hsn, trackStock: p.track_stock, imageCredit: p.image_credit,
});

function image(value) {
  const url = text(value, 'Picture', { max: 150_000 });
  if (url && !/^https:\/\//.test(url) && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(url)) {
    throw bad('The picture must be an https address or a PNG, JPEG or WebP file.');
  }
  return url || null;
}

function fields(b) {
  const gstRate = number(b.gstRate, 'GST rate', { max: 100, fallback: 0 });
  if (!GST_RATES.includes(gstRate)) throw bad(`GST must be one of ${GST_RATES.join(', ')} percent.`);
  const hsn = text(b.hsn, 'HSN code', { max: 8 });
  if (hsn && !/^\d{4,8}$/.test(hsn)) throw bad('The HSN code has 4 to 8 digits.');
  return [
    text(b.name, 'Product name', { required: true }), text(b.barcode, 'Barcode', { max: 40 }) || null,
    text(b.category, 'Category', { max: 40 }) || 'General', number(b.price, 'Price'), number(b.costPrice, 'Cost price', { fallback: 0 }),
    number(b.stock, 'Stock', { min: -999_999, decimals: 3, fallback: 0 }), number(b.minStock, 'Low stock level', { decimals: 3, fallback: 5 }),
    date(b.expiryDate, 'Expiry date', null), text(b.unit, 'Unit', { max: 12 }) || 'pcs', image(b.imageUrl), gstRate, hsn, b.trackStock !== false, text(b.imageCredit, 'Photo credit', { max: 160 }),
  ];
}

const duplicate = (err) => (err.code === '23505' ? new HttpError(409, 'BARCODE_TAKEN', 'Another product already has this barcode.') : err);

export function productRoutes({ db, fetch = globalThis.fetch }) {
  const router = Router();

  router.get('/', async (req, res) => {
    const rows = await db.query(`SELECT ${COLUMNS} FROM products WHERE shop_id = $1 AND active ORDER BY name`, [req.shop.id]);
    res.json({ products: rows.map((p) => view(p, req.user)) });
  });

  router.get('/:id/photo', async (req, res) => {
    const [row] = await db.query('SELECT image_url FROM products WHERE id = $1 AND shop_id = $2', [uuid(req.params.id, 'Product'), req.shop.id]);
    const [, type, data] = /^data:(image\/\w+);base64,(.+)$/.exec(row?.image_url || '') || [];
    if (!data) throw notFound('Picture');
    res.set('Cache-Control', 'private, max-age=31536000, immutable').type(type).send(Buffer.from(data, 'base64'));
  });

  router.use(ownerOnly);

  router.get('/photos', async (req, res) => {
    const query = text(req.query.q, 'Search', { max: 120 });
    const barcode = text(req.query.barcode, 'Barcode', { max: 40 });
    if (!query && !barcode) return res.json({ reached: true, photos: [] });
    return res.json(await findPhotos(fetch, { query, barcode }));
  });

  router.get('/lookup/:barcode', async (req, res) => {
    const known = await byBarcode(fetch, req.params.barcode);
    res.json(known?.name ? { found: true, name: known.name, photo: known.photo } : { found: false }); // The owner can still type the name.
  });

  router.post('/', async (req, res) => {
    const values = fields(req.body);
    const [row] = await db.query(
      `INSERT INTO products (shop_id, name, barcode, category, price, cost_price, stock_quantity, min_stock_threshold, expiry_date, unit, image_url, gst_rate, hsn, track_stock, image_credit)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING ${COLUMNS}`, [req.shop.id, ...values])
      .catch((err) => { throw duplicate(err); });
    res.status(201).json({ product: view(row, req.user) });
  });

  router.put('/:id', async (req, res) => {
    const id = uuid(req.params.id, 'Product');
    // The form sends the photo's own address back when the photo was not touched.
    const keep = String(req.body.imageUrl).startsWith(`/api/products/${id}/photo`);
    const values = fields(keep ? { ...req.body, imageUrl: '' } : req.body);
    // Stock is left alone here: a bill may have changed it while the form was open.
    const [row] = await db.query(
      `UPDATE products SET name = $3, barcode = $4, category = $5, price = $6, cost_price = $7, min_stock_threshold = $8,
         expiry_date = $9, unit = $10, image_url = CASE WHEN $16::boolean THEN image_url ELSE $11 END, gst_rate = $12, hsn = $13, track_stock = $14, image_credit = $15
       WHERE id = $1 AND shop_id = $2 AND active RETURNING ${COLUMNS}`,
      [id, req.shop.id, ...values.slice(0, 5), ...values.slice(6), keep])
      .catch((err) => { throw duplicate(err); });
    if (!row) throw notFound('Product');
    res.json({ product: view(row, req.user) });
  });

  /** Adds to, or takes from, what is there now. */
  router.post('/:id/stock', async (req, res) => {
    const change = number(req.body.change, 'Quantity', { min: -999_999, max: 999_999, decimals: 3 });
    const [row] = await db.query(
      `UPDATE products SET stock_quantity = stock_quantity + $3::numeric WHERE id = $1 AND shop_id = $2 AND active RETURNING ${COLUMNS}`,
      [uuid(req.params.id, 'Product'), req.shop.id, change]);
    if (!row) throw notFound('Product');
    res.json({ product: view(row, req.user) });
  });

  // Kept in the database, because old bills and reports still refer to it.
  router.delete('/:id', async (req, res) => {
    const rows = await db.query('UPDATE products SET active = FALSE WHERE id = $1 AND shop_id = $2 AND active RETURNING id',
      [uuid(req.params.id, 'Product'), req.shop.id]);
    if (!rows.length) throw notFound('Product');
    res.json({ ok: true });
  });

  return router;
}
