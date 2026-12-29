import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';
import { hashPassword } from '../server/auth.js';
import { startApp } from './helpers.js';

let app;
let admin;
before(async () => {
  app = await startApp();
  await app.db.query('INSERT INTO admins (email, password_hash) VALUES ($1, $2)', ['boss@example.com', await hashPassword('admin-password')]);
  admin = app.client();
  assert.equal((await admin.post('/admin/login', { email: 'Boss@example.com ', password: 'admin-password' })).status, 200);
});
after(() => app.stop());

test('only admins get in, and shops and admins stay apart', async () => {
  const owner = await app.newShop();
  const nobody = app.client();
  const asks = [['get', '/admin/me'], ['get', '/admin/shops'], ['get', '/admin/log'], ['post', '/admin/shops'], ['put', '/admin/signup'], ['patch', '/admin/shops/x'], ['post', '/admin/owners/x/password'], ['post', '/admin/password']];
  for (const [method, url] of asks) for (const c of [owner, nobody]) assert.equal((await c[method](url, {})).status, 401, url);
  assert.equal((await nobody.post('/admin/login', { email: owner.email, password: 'correct-horse' })).status, 401, 'an owner is not an admin');
  assert.equal((await nobody.post('/auth/login', { email: 'boss@example.com', password: 'admin-password' })).status, 401, 'an admin is not a shop user');
  // A shop's session does not work as an admin's, nor the other way round, even with the same secret.
  const crossed = app.client();
  crossed.cookie = owner.cookie.replace('qb_session=', 'qb_admin=');
  assert.equal((await crossed.get('/admin/me')).status, 401);
  crossed.cookie = admin.cookie.replace('qb_admin=', 'qb_session=');
  assert.equal((await crossed.get('/products')).status, 401);
  const [{ id }] = await app.db.query('SELECT id FROM admins');
  crossed.cookie = `qb_admin=${jwt.sign({ v: 0 }, 'test-secret-that-is-long-enough-000', { subject: id })}`;
  assert.equal((await crossed.get('/admin/me')).status, 401, 'a session not made for admins');
});
test('the shop list shows totals, not bills or customers', async () => {
  const owner = await app.newShop('Totals');
  const p = await owner.product({ price: 50, stock: 10 });
  const { customer } = (await owner.post('/customers', { name: 'Secret Person', phone: '9876543210' })).body;
  assert.equal((await owner.post('/sales', app.bill([[p, 2]], 100, { customerId: customer.id }))).status, 201);
  const gone = await owner.post('/sales', app.bill([[p, 1]], 50));
  assert.equal((await owner.post(`/sales/${gone.body.sale.id}/cancel`)).status, 200);
  const { body } = await admin.get('/admin/shops');
  const shop = body.shops.find((s) => s.name === 'Totals');
  assert.deepEqual([shop.bills, shop.total, shop.products, shop.cashiers, shop.active], [1, 100, 1, 0, true]);
  assert.deepEqual(shop.owners.map((o) => o.email), [owner.email]);
  assert.ok(shop.lastBill);
  assert.doesNotMatch(JSON.stringify(body), /Secret Person|9876543210|password|hash/i);
});
test('a paused shop is locked out until it is resumed', async () => {
  const owner = await app.newShop('Paused');
  const other = await app.newShop('Open');
  const shop = (await admin.get('/admin/shops')).body.shops.find((s) => s.name === 'Paused');
  assert.equal((await admin.patch(`/admin/shops/${shop.id}`, {})).status, 400);
  assert.equal((await admin.patch(`/admin/shops/${shop.id}`, { active: false })).status, 200);
  assert.equal((await owner.get('/products')).status, 401);
  const login = { email: owner.email, password: 'correct-horse' };
  assert.equal((await owner.post('/auth/login', login)).body.code, 'SHOP_OFF');
  assert.equal((await owner.post('/auth/login', { ...login, password: 'wrong-guess' })).body.code, 'WRONG_LOGIN', 'strangers do not learn that the shop is paused');
  assert.equal((await other.get('/products')).status, 200);
  await admin.patch(`/admin/shops/${shop.id}`, { active: true });
  assert.equal((await owner.post('/auth/login', login)).status, 200);
  assert.equal((await admin.patch('/admin/shops/00000000-0000-4000-8000-000000000000', { active: false })).status, 404);
});
test('an admin adds a shop and resets its owner', async () => {
  const made = await admin.post('/admin/shops', { shopName: 'New one', name: 'Asha', email: 'asha@example.com' });
  assert.equal(made.status, 201);
  assert.equal((await admin.post('/admin/shops', { shopName: 'Again', name: 'Asha', email: 'asha@example.com' })).body.code, 'EMAIL_TAKEN');
  assert.equal((await app.db.query("SELECT 1 FROM shops WHERE name = 'Again'")).length, 0);
  const asha = app.client();
  const first = await asha.post('/auth/login', made.body);
  assert.equal(first.body.user.role, 'owner');
  assert.equal(first.body.shop.name, 'New one');
  const cashier = (await asha.post('/shop/staff', { name: 'C', email: 'c@example.com', password: 'cash-password' })).body.person;
  assert.equal((await admin.post(`/admin/owners/${cashier.id}/password`)).status, 404, 'cashiers belong to their owner');
  const reset = await admin.post(`/admin/owners/${first.body.user.id}/password`);
  assert.notEqual(reset.body.password, made.body.password);
  assert.equal((await asha.get('/products')).status, 401, 'signed out everywhere');
  assert.equal((await asha.post('/auth/login', made.body)).status, 401);
  assert.equal((await asha.post('/auth/login', reset.body)).status, 200);
  const { log } = (await admin.get('/admin/log')).body;
  assert.deepEqual(log.slice(0, 2).map((l) => [l.action, l.shop, l.admin]), [['password_reset', 'New one', 'boss@example.com'], ['shop_added', 'New one', 'boss@example.com']]);
  assert.ok(!JSON.stringify(log).includes(reset.body.password));
});
test('sign-up can be closed', async () => {
  const join = (email) => app.client().post('/auth/register', { shopName: 'J', name: 'J', email, password: 'long-enough' });
  await admin.put('/admin/signup', { open: false });
  assert.equal((await join('j1@example.com')).body.code, 'SIGNUP_CLOSED');
  assert.deepEqual((await admin.get('/admin/shops')).body.signup, { open: false, locked: false });
  await admin.put('/admin/signup', { open: true });
  assert.equal((await join('j1@example.com')).status, 201);
});
test('guessing an admin password locks the account, and a new password ends old sessions', async () => {
  await app.db.query('INSERT INTO admins (email, password_hash) VALUES ($1, $2)', ['two@example.com', await hashPassword('second-password')]);
  const [here, there] = [app.client(), app.client()];
  const login = { email: 'two@example.com', password: 'second-password' };
  for (const c of [here, there]) await c.post('/admin/login', login);
  assert.equal((await here.post('/admin/password', { current: 'nope', next: 'another-password' })).body.code, 'WRONG_PASSWORD');
  assert.equal((await here.post('/admin/password', { current: 'second-password', next: 'another-password' })).status, 200);
  assert.equal((await here.get('/admin/me')).status, 200);
  assert.equal((await there.get('/admin/me')).status, 401);
  for (let i = 0; i < 8; i += 1) await there.post('/admin/login', login);
  assert.equal((await there.post('/admin/login', { ...login, password: 'another-password' })).status, 429);
});
