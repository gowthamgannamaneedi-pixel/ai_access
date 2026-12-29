import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { mergeBills, tableNames } from '../client/js/business.js';
import { startApp } from './helpers.js';

let app;
before(async () => { app = await startApp(); });
after(() => app.stop());

const line = (p, quantity, sent = 0, note = '') => ({ productId: p.id, quantity, sent, note });
const table = (label, lines, more = {}) => ({ kind: 'table', label, lines, change: randomUUID(), ...more });

test('table names from what the owner types', () => {
  assert.deepEqual(tableNames('1-3, Roof 1-2, Bar'), ['1', '2', '3', 'Roof 1', 'Roof 2', 'Bar']);
  assert.deepEqual(tableNames(' 2-1 , , A1-A3, 1, 1'), ['2-1', 'A1', 'A2', 'A3', '1']);
  assert.equal(tableNames('1-999').length, 300);
});

test('two waiters at one table: nothing is lost and nothing doubles', () => {
  const bill = (...lines) => ({ lines, discount: 0, customerId: null });
  const l = (productId, quantity, sent = 0, note = '') => ({ productId, quantity, sent, note });
  const base = bill(l('dosa', 2, 2), l('tea', 1));
  assert.deepEqual(mergeBills(base, bill(l('dosa', 3, 2), l('tea', 1)), bill(l('dosa', 2, 2), l('tea', 1), l('naan', 4))).lines, [l('dosa', 3, 2), l('tea', 1), l('naan', 4)]);
  assert.deepEqual(mergeBills(base, bill(l('dosa', 3, 2), l('tea', 1)), bill(l('dosa', 4, 2), l('tea', 1))).lines[0], l('dosa', 5, 2));
  assert.deepEqual(mergeBills(base, bill(l('dosa', 2, 2)), base).lines, [l('dosa', 2, 2)], 'taken off here');
  assert.deepEqual(mergeBills(base, bill(l('dosa', 0, 2), l('tea', 1)), base).lines[0], l('dosa', 0, 2), 'the kitchen still has to hear it');
  assert.equal(mergeBills(base, bill(l('dosa', 2, 2, 'no onion')), base).lines[0].note, 'no onion');
  assert.deepEqual(mergeBills(null, bill(l('dosa', 1)), bill(l('dosa', 2))).lines, [l('dosa', 3)], 'both opened the table');
});

test('an open bill is shared, and an old copy cannot overwrite a newer one', async () => {
  const c = await app.newShop();
  const dosa = await c.product({ name: 'Dosa', trackStock: false });
  const id = randomUUID();
  const change = randomUUID();
  const first = await c.put(`/open-bills/${id}`, table('4', [line(dosa, 2)], { change }));
  assert.equal(first.body.open.version, 1);
  const second = await c.put(`/open-bills/${id}`, table('4', [line(dosa, 3, 2, 'crisp')], { version: 1 }));
  assert.equal(second.body.open.version, 2);
  const old = await c.put(`/open-bills/${id}`, table('4', [line(dosa, 9)], { version: 1 }));
  assert.equal(old.body.code, 'STALE');
  assert.deepEqual(old.body.open.lines, [line(dosa, 3, 2, 'crisp')]);
  assert.ok(old.body.open.changes.includes(change), 'a device can see that its lost save arrived');
  assert.equal((await c.put(`/open-bills/${randomUUID()}`, table('4', [line(dosa, 1)]))).body.code, 'TABLE_TAKEN');
  assert.equal((await c.put(`/open-bills/${randomUUID()}`, table('5', [line(dosa, 1)]))).status, 200);
  assert.equal((await c.put(`/open-bills/${id}`, table('5', [line(dosa, 3)], { version: 2 }))).body.code, 'TABLE_TAKEN', 'moving to a taken table');
  assert.equal((await c.get('/open-bills')).body.open.length, 2);

  const other = await app.newShop();
  assert.deepEqual((await other.get('/open-bills')).body.open, []);
  await other.del(`/open-bills/${id}`);
  assert.equal((await c.get('/open-bills')).body.open.length, 2, 'another shop cannot close it');
  assert.equal((await c.del(`/open-bills/${id}`)).status, 200);
  assert.equal((await c.get('/open-bills')).body.open.length, 1);
});

test('two devices open the same table at the same moment: one bill', async () => {
  const c = await app.newShop();
  const dosa = await c.product({ trackStock: false });
  const all = await Promise.all(Array.from({ length: 8 }, () => c.put(`/open-bills/${randomUUID()}`, table('1', [line(dosa, 1)]))));
  assert.equal(all.filter((r) => r.status === 200).length, 1);
  assert.ok(all.filter((r) => r.status !== 200).every((r) => r.body.code === 'TABLE_TAKEN' && r.body.open.id));
});

test('paying closes the open bill, and it stays closed', async () => {
  const c = await app.newShop();
  const dosa = await c.product({ price: 80, trackStock: false });
  const sale = app.bill([[dosa, 2]], 160, { orderLabel: 'Table 4', openVersion: 1 });
  await c.put(`/open-bills/${sale.clientId}`, table('4', [line(dosa, 1)]));
  await c.put(`/open-bills/${sale.clientId}`, table('4', [line(dosa, 2)], { version: 1 }));
  assert.equal((await c.post('/sales', sale)).body.code, 'BILL_CHANGED');
  const paid = await c.post('/sales', { ...sale, openVersion: 2 });
  assert.equal(paid.status, 201);
  assert.equal(paid.body.sale.orderLabel, 'Table 4');
  assert.deepEqual((await c.get('/open-bills')).body.open, []);
  for (const version of [0, 2]) assert.equal((await c.put(`/open-bills/${sale.clientId}`, table('4', [line(dosa, 5)], { version }))).body.code, 'BILL_CLOSED');
});

test('dishes and services have no stock to run out of', async () => {
  const c = await app.newShop();
  const dosa = await c.product({ stock: 0, trackStock: false });
  assert.equal(dosa.trackStock, false);
  const { body } = await c.post('/sales', app.bill([[dosa, 3]], 150));
  assert.equal(await c.stock(dosa.id), 0);
  await c.put(`/products/${dosa.id}`, { ...dosa, trackStock: true });
  await c.post(`/sales/${body.sale.id}/cancel`);
  assert.equal(await c.stock(dosa.id), 0, 'nothing was taken, so nothing comes back');
  assert.equal((await c.get('/reports/stock')).body.reorder.length, 1);
});

test('a new business starts with what suits it', async () => {
  const c = app.client();
  const open = (businessType, n) => c.post('/auth/register', { shopName: 'X', name: 'O', email: `kind${n}@example.com`, password: 'correct-horse', businessType });
  assert.equal((await open('toString', 1)).status, 400);
  const { shop } = (await open('restaurant', 2)).body;
  assert.equal(shop.businessType, 'restaurant');
  assert.equal(shop.tables, '1-10');
  const changed = await c.put('/shop', { ...shop, tables: '1-4', businessType: 'salon' });
  assert.deepEqual([changed.body.shop.businessType, changed.body.shop.tables], ['salon', '1-4']);
});
