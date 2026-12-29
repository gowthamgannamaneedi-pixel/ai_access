import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { today } from '../server/http.js';
import { financialYear } from '../server/routes/sales.js';
import { startApp } from './helpers.js';

let app;
// Stands in for the Open Food Facts sites: one knows the barcode, one search answers, the others are down.
const PHOTO = 'https://images.openfoodfacts.org/images/products/890/105/800/0456/front_en.3.200.jpg';
const web = async (url) => {
  if (url.includes('/api/v2/product/') && url.includes('openfoodfacts')) return { ok: true, json: async () => ({ product: { product_name: 'Masala Noodles', brands: 'Maggi, Nestle', image_front_small_url: PHOTO } }) };
  if (url.startsWith('https://search.openfoodfacts.org')) {
    return { ok: true, json: async () => ({ hits: [
      { code: '123', product_name: 'Noodles', brands: ['xx:Other'], image_front_small_url: PHOTO.replace('0456', '0001') },
      { code: '890', product_name: 'Masala Noodles', brands: ['xx:Maggi'], image_front_small_url: PHOTO.replace('0456', '0002') },
      { code: '891', product_name: 'Masala Noodles from elsewhere', image_front_small_url: 'https://evil.example/images/products/1/front.200.jpg' },
      { code: '892', product_name: 'Unrelated', image_front_small_url: PHOTO.replace('0456', '0003') }] }) };
  }
  throw new Error('down');
};
before(async () => { app = await startApp({ fetch: web }); });
after(() => app.stop());

test('a bill lowers stock, numbers itself and is saved once', async () => {
  const c = await app.newShop();
  const milk = await c.product();
  const b = app.bill([[milk, 2]], 100);
  const first = await c.post('/sales', b);
  assert.equal(first.status, 201);
  assert.equal(first.body.sale.invoiceNo, `BK/${financialYear()}/0001`);
  assert.ok(first.body.sale.invoiceNo.length <= 16, 'GST allows 16 characters');
  const again = await c.post('/sales', b);
  assert.equal(again.status, 200);
  assert.equal(again.body.sale.id, first.body.sale.id);
  assert.equal(await c.stock(milk.id), 8);
});
test('the server does not trust totals or prices from the browser', async () => {
  const c = await app.newShop();
  const milk = await c.product();
  assert.equal((await c.post('/sales', app.bill([[milk, 2]], 1))).body.code, 'PRICE_CHANGED');
  const b = app.bill([[milk, 1]], 1);
  b.items[0].price = 1;
  assert.equal((await c.post('/sales', b)).body.code, 'PRICE_CHANGED');
  assert.equal((await c.post('/sales', app.bill([[milk, 1]], 50, { payments: [{ method: 'cash', amount: 5 }] }))).body.code, 'PAYMENT_MISMATCH');
  assert.equal((await c.post('/sales', app.bill([], 0))).body.code, 'EMPTY_BILL');
  assert.equal((await c.post('/sales', app.bill([[milk, -1]], -50))).status, 400);
  assert.equal(await c.stock(milk.id), 10);
});
test('selling more than there is needs a second yes', async () => {
  const c = await app.newShop();
  const milk = await c.product({ stock: 1 });
  const b = app.bill([[milk, 3]], 150);
  const refused = await c.post('/sales', b);
  assert.equal(refused.body.code, 'OUT_OF_STOCK');
  assert.equal(refused.body.short[0].stock, 1);
  assert.equal((await c.post('/sales', { ...b, sellAnyway: true })).status, 201);
  assert.equal(await c.stock(milk.id), -2);
});
test('twenty bills at once: no lost stock, no repeated number', async () => {
  const c = await app.newShop();
  const milk = await c.product({ stock: 15 });
  const results = await Promise.all(Array.from({ length: 20 }, () => c.post('/sales', app.bill([[milk, 1]], 50))));
  const ok = results.filter((r) => r.status === 201);
  assert.equal(ok.length, 15);
  assert.equal(new Set(ok.map((r) => r.body.sale.invoiceNo)).size, 15);
  assert.equal(await c.stock(milk.id), 0);
});
test('offline bills keep what was charged, their time, and never count twice', async () => {
  const c = await app.newShop();
  const milk = await c.product({ stock: 1 });
  await c.put(`/products/${milk.id}`, { ...milk, price: 60 });
  const createdAt = new Date(Date.now() - 3 * 3_600_000).toISOString();
  const b = app.bill([[milk, 2]], 100, { offline: true, offlineRef: 'OFF-1', createdAt, rules: { chargeGst: false, pricesIncludeTax: true, roundToRupee: true } });
  Object.assign(b.items[0], { price: 50, name: 'Milk', gstRate: 0 });
  await c.del(`/products/${milk.id}`);
  const r = await c.post('/sales', b);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.deepEqual([r.body.sale.grandTotal, r.body.sale.createdAt, r.body.sale.offlineRef], [100, createdAt, 'OFF-1']);
  assert.equal((await c.post('/sales', b)).status, 200);
});
test('GST bill, and the report that goes with it', async () => {
  const c = await app.newShop();
  assert.equal((await c.put('/shop', { name: 'S', invoicePrefix: 'QB', gstin: 'bad' })).status, 400);
  assert.equal((await c.put('/shop', { name: 'S', invoicePrefix: 'AB', gstin: '36abcde1234f1z5', upiId: 'shop@upi', roundToRupee: false })).status, 200);
  const soap = await c.product({ name: 'Soap', price: 118, costPrice: 70, gstRate: 18 });
  const rice = await c.product({ name: 'Rice', price: 105, costPrice: 80, gstRate: 5 });
  const { sale } = (await c.post('/sales', app.bill([[soap, 1], [rice, 2]], 328))).body;
  assert.deepEqual([sale.taxable, sale.cgst, sale.sgst], [300, 14, 14]);
  const gone = (await c.post('/sales', app.bill([[soap, 1]], 118, { payments: [{ method: 'upi', amount: 100 }, { method: 'card', amount: 18 }] }))).body.sale;
  assert.equal((await c.post(`/sales/${gone.id}/cancel`)).body.sale.status, 'cancelled');
  assert.equal((await c.post(`/sales/${gone.id}/cancel`)).body.code, 'ALREADY_CANCELLED');
  assert.equal(await c.stock(soap.id), 9);
  assert.equal((await c.post('/expenses', { title: 'Rent', amount: 20 })).status, 201);
  const r = (await c.get('/reports')).body;
  assert.deepEqual([r.bills, r.total, r.netSales, r.tax, r.cost, r.expenses, r.profit], [1, 328, 300, 28, 230, 20, 50]);
  assert.deepEqual(r.methods, [{ method: 'cash', amount: 328 }]);
  assert.deepEqual(r.gst, [{ rate: 5, taxable: 200, cgst: 5, sgst: 5 }, { rate: 18, taxable: 100, cgst: 9, sgst: 9 }]);
  assert.deepEqual(r.days, [{ day: today(), total: 328, bills: 1 }]);
  assert.equal(r.cancelled.bills, 1);
  assert.equal(r.topProducts[0].name, 'Rice');
});
test('an empty shop reports zeros, not invented numbers', async () => {
  const c = await app.newShop();
  const r = (await c.get('/reports?from=2026-01-01&to=2026-01-07')).body;
  assert.deepEqual([r.total, r.expenses, r.profit, r.days.length, r.days.every((d) => d.total === 0)], [0, 0, 0, 7, true]);
  assert.equal((await c.get('/reports?from=2026-02-30')).status, 400);
});
test('customer credit: sell, collect, cancel', async () => {
  const c = await app.newShop();
  const milk = await c.product();
  const credit = { payments: [{ method: 'cash', amount: 20 }, { method: 'credit', amount: 80 }] };
  assert.equal((await c.post('/sales', app.bill([[milk, 2]], 100, credit))).body.code, 'CREDIT_NEEDS_CUSTOMER');
  const lakshmi = (await c.post('/customers', { name: 'Lakshmi', phone: '+91 98765 43210' })).body.customer;
  assert.equal(lakshmi.phone, '9876543210');
  assert.equal((await c.post('/customers', { name: 'Other', phone: '09876543210' })).body.code, 'PHONE_TAKEN');
  const sold = (await c.post('/sales', app.bill([[milk, 2]], 100, { ...credit, customerId: lakshmi.id }))).body.sale;
  const balance = async () => (await c.get(`/customers/${lakshmi.id}`)).body;
  assert.equal((await balance()).customer.balance, 80);
  assert.equal((await c.post(`/customers/${lakshmi.id}/payments`, { amount: 80.01 })).body.code, 'OVERPAID');
  assert.equal((await c.post(`/customers/${lakshmi.id}/payments`, { amount: 50, method: 'upi' })).body.customer.balance, 30);
  await c.post(`/sales/${sold.id}/cancel`);
  const end = await balance();
  assert.equal(end.customer.balance, -50, 'the shop now owes her what she paid');
  assert.deepEqual(end.entries.map((e) => e.kind).sort(), ['cancelled', 'credit', 'payment']);
});
test('one shop cannot reach another shop', async () => {
  const [a, b] = [await app.newShop('A'), await app.newShop('B')];
  const milk = await a.product({ barcode: '8901234567890' });
  await b.product({ barcode: '8901234567890' });
  const person = (await a.post('/customers', { name: 'P' })).body.customer;
  const { sale } = (await a.post('/sales', app.bill([[milk, 1]], 50))).body;
  assert.equal((await b.get('/products')).body.products.length, 1);
  assert.equal((await b.get('/sales')).body.sales.length, 0);
  assert.equal((await b.get(`/sales/${sale.id}`)).status, 404);
  assert.equal((await b.post(`/sales/${sale.id}/cancel`)).status, 404);
  assert.equal((await b.put(`/products/${milk.id}`, milk)).status, 404);
  assert.equal((await b.del(`/products/${milk.id}`)).status, 404);
  assert.equal((await b.post(`/products/${milk.id}/stock`, { change: 5 })).status, 404);
  assert.equal((await b.post('/sales', app.bill([[milk, 1]], 50))).body.code, 'PRODUCT_GONE');
  assert.equal((await b.get(`/customers/${person.id}`)).status, 404);
  assert.equal((await b.post(`/customers/${person.id}/payments`, { amount: 1 })).status, 404);
  assert.equal((await b.get('/shop/backup')).body.sales.length, 0);
  assert.equal((await a.get('/shop/backup')).body.sales.length, 1);
});
test('products: checks, barcodes, stock and lookup', async () => {
  const c = await app.newShop();
  const p = await c.product({ barcode: '111', stock: 5, unit: 'kg', expiryDate: '2027-01-31' });
  assert.equal(p.expiryDate, '2027-01-31');
  assert.equal((await c.post('/products', { name: 'X', price: 1, barcode: '111' })).body.code, 'BARCODE_TAKEN');
  assert.equal((await c.post('/products', { name: 'X', price: 1, gstRate: 7 })).status, 400);
  assert.equal((await c.post('/products', { name: 'X' })).status, 400);
  assert.equal((await c.post('/products', { name: 'X', price: 1, imageUrl: 'javascript:alert(1)' })).status, 400);
  assert.equal((await c.put(`/products/${p.id}`, { ...p, name: 'Rice', stock: 999 })).body.product.stock, 5, 'editing does not overwrite stock');
  assert.equal((await c.post(`/products/${p.id}/stock`, { change: 2.5 })).body.product.stock, 7.5);
  assert.equal((await c.put('/products/not-an-id', p)).status, 404);
  assert.equal((await c.get('/products/lookup/8901058000456')).body.name, 'Maggi Masala Noodles');
  await c.del(`/products/${p.id}`);
  assert.equal((await c.post('/products', { name: 'Y', price: 1, barcode: '111' })).status, 201, 'a deleted barcode can be used again');
});
test('products: photos are found, kept out of the list and only shown to their shop', async () => {
  const [c, stranger] = [await app.newShop(), await app.newShop()];
  const found = (await c.get('/products/photos?q=Masala%20Noodles%2070g&barcode=8901058000456')).body;
  assert.deepEqual(found.photos.map((p) => [p.name, p.photo]), [['Maggi Masala Noodles', PHOTO.replace('.200.', '.400.')],
    ['Maggi Masala Noodles', PHOTO.replace('0456', '0002').replace('.200.', '.400.')], ['Other Noodles', PHOTO.replace('0456', '0001').replace('.200.', '.400.')]]);
  assert.equal((await c.get('/products/lookup/8901058000456')).body.photo, PHOTO.replace('.200.', '.400.'));

  const bytes = Buffer.from('not really a jpeg, but it comes back the same');
  const imageUrl = `data:image/jpeg;base64,${bytes.toString('base64')}`;
  const p = await c.product({ imageUrl });
  assert.match(p.imageUrl, new RegExp(`^/api/products/${p.id}/photo\\?v=[0-9a-f]{8}$`));
  const address = p.imageUrl.slice(4);
  const photo = await c.get(address);
  assert.equal(photo.headers.get('content-type'), 'image/jpeg');
  assert.equal(Number(photo.headers.get('content-length')), bytes.length);
  assert.match(photo.headers.get('cache-control'), /private.*immutable/);
  assert.equal((await stranger.get(address)).status, 404);
  assert.equal((await app.client().get(address)).status, 401);

  const renamed = (await c.put(`/products/${p.id}`, { ...p, name: 'Renamed' })).body.product;
  assert.equal(renamed.imageUrl, p.imageUrl, 'saving the form keeps the photo');
  const changed = (await c.put(`/products/${p.id}`, { ...p, imageUrl: `data:image/png;base64,${bytes.toString('base64')}` })).body.product;
  assert.notEqual(changed.imageUrl, p.imageUrl, 'a new photo has a new address');
  assert.equal((await c.put(`/products/${p.id}`, { ...p, imageUrl: '' })).body.product.imageUrl, '');
  assert.equal((await c.get(address)).status, 404);
  const other = await c.product({ name: 'Other' });
  assert.equal((await c.put(`/products/${other.id}`, { ...other, imageUrl: p.imageUrl })).status, 400, 'not the photo of another product');
});
test('reorder advice comes from real sales', async () => {
  const c = await app.newShop();
  const fast = await c.product({ name: 'Fast', stock: 40, minStock: 0 });
  await c.product({ name: 'Slow', stock: 40, minStock: 0 });
  await c.post('/sales', app.bill([[fast, 30]], 1500));
  const r = (await c.get('/reports/stock')).body;
  assert.deepEqual(r.reorder.map((p) => p.name), ['Fast']);
  assert.equal(r.idle.length, 0);
});
test('finding bills', async () => {
  const c = await app.newShop();
  const milk = await c.product();
  const who = (await c.post('/customers', { name: 'Anil 100%' })).body.customer;
  await c.post('/sales', app.bill([[milk, 1]], 50, { customerId: who.id }));
  await c.post('/sales', app.bill([[milk, 1]], 50));
  assert.equal((await c.get('/sales?q=100%25')).body.sales.length, 1);
  assert.equal((await c.get("/sales?q=%27%3B--")).body.sales.length, 0);
  assert.equal((await c.get('/sales?q=0002')).body.sales.length, 1);
  assert.equal((await c.get(`/sales/${randomUUID()}`)).status, 404);
});
test('the financial year turns over on 1 April, Indian time', () => {
  assert.equal(financialYear(new Date('2027-03-31T18:29:00Z')), '26-27');
  assert.equal(financialYear(new Date('2027-03-31T18:31:00Z')), '27-28');
});
