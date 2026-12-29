import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';

const client = new URL('../client/', import.meta.url);

test('every file the app loads is kept for working offline', async () => {
  const sw = await readFile(new URL('sw.js', client), 'utf8');
  const files = new Function(`${sw.slice(sw.indexOf('const FILES'), sw.indexOf('self.addEventListener'))} return FILES;`)();
  const all = (await readdir(client, { recursive: true, withFileTypes: true })).filter((f) => f.isFile())
    .map((f) => `/${`${f.parentPath}/${f.name}`.replaceAll('\\', '/').split('/client/').at(-1).replace(/^\/+/, '').replace(/\/+/g, '/')}`);
  const wanted = all.filter((f) => /\.(js|css|woff2)$/.test(f) && f !== '/sw.js' && f !== '/js/admin.js'); // The admin portal needs the internet.
  assert.ok(wanted.length > 20);
  assert.deepEqual(wanted.filter((f) => !files.includes(f)), [], 'missing from sw.js');
  assert.deepEqual(files.filter((f) => f !== '/' && !all.includes(f)), [], 'listed in sw.js but not there');
});

test('products get the picture that fits them', async () => {
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  globalThis.document = { documentElement: {} };
  const { kindOf } = await import('../client/js/pictures.js');
  const seen = Object.fromEntries(['Toned Milk 500ml', 'Butter Biscuits', 'Tea Powder 250g', 'Washing Powder 1kg', 'Sunflower Oil 1L', 'బియ్యం', 'Eggs', 'Beggar', 'Gift wrap']
    .map((name) => [name, kindOf(name)]));
  assert.deepEqual(seen, { 'Toned Milk 500ml': 'milk', 'Butter Biscuits': 'biscuit', 'Tea Powder 250g': 'cup', 'Washing Powder 1kg': 'wash', 'Sunflower Oil 1L': 'oil', 'బియ్యం': 'sack', Eggs: 'egg', Beggar: undefined, 'Gift wrap': undefined });
});

test('other trades get their own pictures', async () => {
  const { kindOf } = await import('../client/js/pictures.js');
  const wanted = { 'Masala Dosa': 'dish', 'Butter Naan': 'dish', 'Idli Rava 1kg': 'sack', 'Curry Leaves': undefined, 'Ice Cream': 'bowl', 'Cotton T-shirt': 'shirt', 'Mysore Sandal Soap': 'soap', 'Leather Sandals': 'shoe', Haircut: 'scissors', 'Hair Oil 200ml': 'oil', 'Fast Charger': 'plug', 'Screen repair': 'tool', 'Paracetamol tablet': 'medicine', 'Cheese Pizza': 'pizza', 'Masala Chai': 'cup' };
  assert.deepEqual(Object.fromEntries(Object.keys(wanted).map((n) => [n, kindOf(n)])), wanted);
});
test('every phrase exists in every language', async () => {
  const { LANGUAGES, WORDS } = await import('../client/js/i18n.js');
  assert.deepEqual(Object.entries(WORDS).filter(([, w]) => w.length !== LANGUAGES.length || w.some((x) => !x)).map(([k]) => k), []);
  const used = new Set();
  for (const f of await readdir(new URL('js/', client), { recursive: true })) {
    if (f.endsWith('.js')) for (const [, k] of (await readFile(new URL(`js/${f.replaceAll('\\', '/')}`, client), 'utf8')).matchAll(/\bt\('(\w+)'/g)) used.add(k);
  }
  assert.deepEqual([...used].filter((k) => !WORDS[k]), []);
});
