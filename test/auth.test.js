import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';
import { loadConfig } from '../server/config.js';
import { migrate, sessionSecret } from '../server/db/index.js';
import { emptyDb, startApp } from './helpers.js';

let app;
before(async () => { app = await startApp(); });
after(() => app.stop());

test('nothing works without signing in', async () => {
  const c = app.client();
  for (const url of ['/products', '/customers', '/sales', '/reports', '/reports/stock', '/expenses', '/shop/staff', '/shop/backup', '/auth/me']) {
    assert.equal((await c.get(url)).status, 401, url);
  }
  for (const url of ['/products', '/sales', '/expenses', '/customers', '/shop/staff']) assert.equal((await c.post(url, {})).status, 401, url);
  assert.equal((await c.get('/health')).status, 200);
});
test('the version 1 demo login is gone', async () => {
  assert.equal((await app.client().post('/auth/login', { email: 'cashier@quickbill.com', password: '123456' })).status, 401);
});
test('nobody can pick their own role', async () => {
  const c = app.client();
  const r = await c.post('/auth/register', { shopName: 'A', name: 'B', email: 'x@example.com', password: 'long-enough', role: 'admin', shop_id: 'z' });
  assert.equal(r.status, 201);
  assert.equal(r.body.user.role, 'owner');
  assert.match(r.headers.get('set-cookie'), /HttpOnly/);
  assert.match(r.headers.get('set-cookie'), /SameSite=Strict/);
  assert.equal((await app.client().post('/auth/register', { shopName: 'A', name: 'B', email: 'X@example.com', password: 'long-enough' })).body.code, 'EMAIL_TAKEN');
  assert.equal((await app.db.query("SELECT COUNT(*)::int AS n FROM shops WHERE name = 'A'"))[0].n, 1);
  assert.equal((await app.client().post('/auth/register', { shopName: 'A', name: 'B', email: 'y@example.com', password: 'short' })).body.code, 'WEAK_PASSWORD');
});
test('forged and foreign requests are refused', async () => {
  const c = await app.newShop();
  const { user } = (await c.get('/auth/me')).body;
  const evil = app.client();
  evil.cookie = `qb_session=${jwt.sign({ v: 0 }, 'quickbill_super_secret_jwt_key_2026_safe', { subject: user.id })}`;
  assert.equal((await evil.get('/auth/me')).status, 401);
  evil.cookie = `qb_session=${jwt.sign({ v: 0 }, '', { subject: user.id, algorithm: 'none' })}`;
  assert.equal((await evil.get('/auth/me')).status, 401);
  assert.equal((await c.post('/customers', 'name=x', { 'Content-Type': 'application/x-www-form-urlencoded' })).status, 415);
  assert.equal((await c.post('/customers', '{bad')).status, 400);
});
test('cashiers can sell but not see or change owner things', async () => {
  const owner = await app.newShop();
  const p = await owner.product();
  const made = await owner.post('/shop/staff', { name: 'Ravi', email: 'ravi@example.com', password: 'ravi-password' });
  assert.equal(made.status, 201);
  const ravi = app.client();
  assert.equal((await ravi.post('/auth/login', { email: ' RAVI@example.com', password: 'ravi-password' })).status, 200);
  const list = (await ravi.get('/products')).body.products;
  assert.equal(list.length, 1);
  assert.equal('costPrice' in list[0], false);
  const sold = await ravi.post('/sales', app.bill([[p, 1]], 50));
  assert.equal(sold.status, 201);
  assert.equal('costPrice' in sold.body.sale.items[0], false);
  assert.equal(sold.body.sale.cashier, 'Ravi');
  for (const [method, url] of [['get', '/reports'], ['get', '/expenses'], ['get', '/shop/staff'], ['get', '/shop/backup'], ['post', '/products'], ['put', `/products/${p.id}`],
    ['del', `/products/${p.id}`], ['post', `/products/${p.id}/stock`], ['put', '/shop'], ['post', '/shop/staff'], ['post', `/sales/${sold.body.sale.id}/cancel`]]) {
    assert.equal((await ravi[method](url, {})).status, 403, `${method} ${url}`);
  }
  assert.equal((await owner.patch(`/shop/staff/${made.body.person.id}`, { active: false })).status, 200);
  assert.equal((await ravi.get('/products')).status, 401, 'switched off at once');
  assert.equal((await app.client().post('/auth/login', { email: 'ravi@example.com', password: 'ravi-password' })).body.code, 'ACCOUNT_OFF');
});
test('changing the password signs out other devices', async () => {
  const a = await app.newShop();
  const b = app.client();
  await b.post('/auth/login', { email: a.email, password: 'correct-horse' });
  assert.equal((await a.post('/auth/password', { current: 'nope', next: 'another-one' })).body.code, 'WRONG_PASSWORD');
  assert.equal((await a.post('/auth/password', { current: 'correct-horse', next: 'another-one' })).status, 200);
  assert.equal((await a.get('/auth/me')).status, 200);
  assert.equal((await b.get('/auth/me')).status, 401);
});
test('repeated wrong passwords lock the account', async () => {
  const owner = await app.newShop();
  const c = app.client();
  for (let i = 0; i < 8; i += 1) assert.equal((await c.post('/auth/login', { email: owner.email, password: 'wrong' })).status, 401);
  assert.equal((await c.post('/auth/login', { email: owner.email, password: 'correct-horse' })).status, 429);
});
test('production will not start with unsafe settings', () => {
  const ok = { NODE_ENV: 'production', DATABASE_URL: 'postgres://x', JWT_SECRET: 'x'.repeat(40) };
  assert.equal(loadConfig(ok).production, true);
  assert.throws(() => loadConfig({ ...ok, DATABASE_URL: '' }), /DATABASE_URL/);
  assert.equal(loadConfig(ok).jwtSecret, ok.JWT_SECRET);
  for (const JWT_SECRET of ['short', 'quickbill_super_secret_jwt_key_2026_safe']) assert.equal(loadConfig({ ...ok, JWT_SECRET }).jwtSecret, '');
  assert.notEqual(loadConfig({ JWT_SECRET: 'quickbill_super_secret_jwt_key_2026_safe' }).jwtSecret, 'quickbill_super_secret_jwt_key_2026_safe');
});
test('a live server without a JWT_SECRET makes one key and keeps it', async () => {
  const config = loadConfig({ NODE_ENV: 'production', DATABASE_URL: 'postgres://x' });
  assert.equal(config.jwtSecret, '');
  const db = await emptyDb();
  try {
    await migrate(db);
    const [a, b] = await Promise.all([sessionSecret(db, config), sessionSecret(db, config)]);
    assert.equal(a, b);
    assert.equal(await sessionSecret(db, config), a);
    assert.ok(a.length >= 64);
    assert.equal(await sessionSecret(db, { jwtSecret: 'from-the-settings' }), 'from-the-settings');
  } finally { await db.close(); }
});
