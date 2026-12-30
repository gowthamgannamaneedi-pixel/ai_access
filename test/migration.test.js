import assert from 'node:assert/strict';
import { test } from 'node:test';
import { migrate, pendingMigrations } from '../server/db/index.js';
import { emptyDb } from './helpers.js';

test('a version 1 database moves over with its data', async () => {
  const db = await emptyDb();
  await db.tx((t) => t.exec(`DO $$ BEGIN CREATE ROLE anon; CREATE ROLE authenticated; EXCEPTION WHEN duplicate_object THEN NULL; END $$`));
  await migrate(db, { upTo: '001_base.sql' });
  await db.tx((t) => t.exec(`
    GRANT ALL ON users, products, sales, expenses TO anon, authenticated;
    INSERT INTO users (email, password, role) VALUES ('Boss@x.com', '$2a$10$abcdefghijklmnopqrstuv', 'admin'), ('plain@x.com', '123456', 'cashier');
    INSERT INTO products (sku, barcode, name, price, cost_price, stock_quantity) VALUES ('S1', 'B1', 'Milk', 65, 50, 24);
    INSERT INTO products (sku, barcode, name, price, image_url) VALUES ('S2', 'B2', 'Own photo', 10, 'https://example.com/a.jpg');
    INSERT INTO expenses (title, amount) VALUES ('Rent', 15000);
    INSERT INTO sales (invoice_no, items, subtotal, tax, grand_total, payment_method) VALUES
      ('INV-1', '[{"barcode":"B1","name":"Milk","price":65,"quantity":2,"total":130}]', 130, 0, 130, 'cash'),
      ('INV-2', '[]', 100, 5, 105, 'Split (Cash: ₹50.00, Card: ₹0.00, UPI: ₹55.00)');`));
  assert.deepEqual(await migrate(db), ['002_shops_gst_credit.sql', '003_admin.sql', '004_business.sql', '005_session_secret.sql', '006_plans.sql']);
  assert.deepEqual(await pendingMigrations(db), []);
  assert.deepEqual(await migrate(db), [], 'running it again does nothing');

  assert.deepEqual(await db.query('SELECT name, plan, paid_until FROM shops'), [{ name: 'My shop', plan: 'free', paid_until: null }], 'shops from before the plans stay free');
  const users = await db.query('SELECT email, role, active, password_hash FROM users ORDER BY email');
  assert.deepEqual(users.map((u) => [u.email, u.role, u.active, Boolean(u.password_hash)]), [['boss@x.com', 'cashier', false, true], ['plain@x.com', 'cashier', false, false]]);
  const [milk, own] = await db.query('SELECT price, stock_quantity, image_url FROM products ORDER BY name');
  assert.deepEqual(milk, { price: 65, stock_quantity: 24, image_url: null }, 'the stock photo of version 1 is gone');
  assert.equal(own.image_url, 'https://example.com/a.jpg');
  const sales = await db.query('SELECT invoice_no, taxable, payments FROM sales ORDER BY invoice_no');
  assert.deepEqual(sales[0].payments, [{ method: 'cash', amount: 130 }]);
  assert.equal(sales[1].taxable, 100);
  assert.deepEqual(sales[1].payments.map((p) => p.amount), [50, 0, 55]);

  const open = await db.query(`SELECT table_name FROM information_schema.role_table_grants WHERE grantee IN ('anon', 'authenticated') AND table_schema = 'public'`);
  assert.deepEqual(open, [], 'the public API keys can no longer reach any table');
  const [{ bare }] = await db.query(`SELECT COUNT(*)::int AS bare FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND NOT relrowsecurity`);
  assert.equal(bare, 0);
  await db.close();
});
