import { randomUUID } from 'node:crypto';
import { createApp } from '../server/app.js';
import { migrate, openDb } from '../server/db/index.js';

/** An empty database: built in by default, or on a real server when TEST_DATABASE_URL is set. */
export async function emptyDb() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return openDb();
  const admin = await openDb({ url });
  const name = `quickbill_test_${randomUUID().replaceAll('-', '')}`;
  await admin.query(`CREATE DATABASE ${name}`);
  const address = new URL(url);
  address.pathname = `/${name}`;
  const db = await openDb({ url: address.href });
  return { ...db, close: async () => { await db.close(); await admin.query(`DROP DATABASE ${name} WITH (FORCE)`); await admin.close(); } };
}

export async function startApp(options = {}) {
  const db = await emptyDb();
  await migrate(db);
  const config = { production: false, jwtSecret: 'test-secret-that-is-long-enough-000', allowSignup: true, authLimit: 1000, ...options.config };
  const server = await new Promise((resolve) => {
    const s = createApp({ db, config, fetch: options.fetch }).listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;

  /** A browser of its own: it keeps its session cookie. */
  function client() {
    let cookie = '';
    const call = async (method, url, body, headers = {}) => {
      const res = await fetch(base + url, {
        method, headers: { ...(method !== 'GET' && { 'Content-Type': 'application/json' }), cookie, ...headers },
        body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body ?? {}),
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      return { status: res.status, headers: res.headers, body: await res.json().catch(() => null) };
    };
    return {
      get: (url) => call('GET', url), post: (url, body, headers) => call('POST', url, body, headers), put: (url, body) => call('PUT', url, body),
      patch: (url, body) => call('PATCH', url, body), del: (url) => call('DELETE', url),
      get cookie() { return cookie; }, set cookie(v) { cookie = v; },
    };
  }

  let n = 0;
  async function newShop(name = 'Shop') {
    const c = client();
    n += 1;
    const res = await c.post('/auth/register', { shopName: name, name: 'Owner', email: `owner${n}@example.com`, password: 'correct-horse' });
    if (res.status !== 201) throw new Error(JSON.stringify(res.body));
    c.email = `owner${n}@example.com`;
    c.product = async (fields = {}) => {
      const r = await c.post('/products', { name: 'Milk', price: 50, costPrice: 40, stock: 10, gstRate: 0, ...fields });
      if (r.status !== 201) throw new Error(JSON.stringify(r.body));
      return r.body.product;
    };
    c.stock = async (id) => (await c.get('/products')).body.products.find((p) => p.id === id)?.stock;
    return c;
  }
  const bill = (lines, total, extra = {}) => ({
    clientId: randomUUID(), items: lines.map(([p, quantity]) => ({ productId: p.id, quantity })), discount: 0,
    expectedTotal: total, payments: [{ method: 'cash', amount: total }], ...extra,
  });
  return { db, client, newShop, bill, stop: async () => { server.closeAllConnections(); server.close(); await db.close(); } };
}
