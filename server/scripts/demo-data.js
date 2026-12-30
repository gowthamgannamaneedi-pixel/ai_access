// Example shops with made-up products and bills, one for each kind of business. Never touches a real database.
// Only adds the ones that are missing, so it never changes a shop that is already there.
//   npm run demo        (stop the server first)
import { randomUUID } from 'node:crypto';
import { hashPassword } from '../auth.js';
import { createApp } from '../app.js';
import { loadConfig } from '../config.js';
import { migrate, openDb } from '../db/index.js';
import { SHOPS } from './demo-shops.js';

const config = loadConfig();
if (config.databaseUrl) { console.error('DATABASE_URL is set. Demo data only goes into the local database.'); process.exit(1); }
const db = await openDb({ dir: config.databaseDir });
await migrate(db);
const EMAIL = 'demo@example.com';
const missing = async (table, email) => !(await db.query(`SELECT 1 FROM ${table} WHERE email = $1`, [email])).length;

const password = 'demo-shop-2026';
const server = await new Promise((resolve) => { const s = createApp({ db, config: { ...config, clientDir: null } }).listen(0, '127.0.0.1', () => resolve(s)); });
let cookie = '';
const post = async (path, body, method = 'POST') => {
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, { method, headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(body) });
  cookie = res.headers.get('set-cookie')?.split(';')[0] || cookie;
  const data = await res.json();
  if (!res.ok) throw new Error(data.message);
  return data;
};
const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
// Real packets, with their photos from Open Food Facts and its sister sites (CC BY-SA). Without internet the drawings stay.
const goods = [
  ['Amul Taaza Milk 500ml', 'Dairy', 28, 25, 60, 'pcs', 0, 3, '8901262150217', 'food/890/126/215/0217/front_en.35'],
  ['Curd 400g', 'Dairy', 35, 30, 24, 'pcs', 5, 6, '89000000000011'],
  ['Amul Butter 100g', 'Dairy', 58, 50, 4, 'pcs', 5, 60, '8901262010016', 'food/890/126/201/0016/front_en.53'],
  ['India Gate Basmati Rice 1kg', 'Grains', 112, 96, 40, 'pcs', 5, 300, '0690225101134', 'food/069/022/510/1134/front_en.25'],
  ['Toor Dal', 'Grains', 148, 128, 32, 'kg', 0, 0, ''],
  ['Aashirvaad Atta 5kg', 'Grains', 255, 228, 14, 'pcs', 5, 80, '8901725121136', 'food/890/172/512/1136/front_en.3'],
  ['Tata Salt 1kg', 'Grains', 28, 24, 55, 'pcs', 0, 500, '14018808', 'food/14018808/front_en.7'],
  ['Fortune Sunflower Oil 1L', 'Oils', 165, 149, 26, 'pcs', 5, 200, '8906007280272', 'food/890/600/728/0272/front_en.3'],
  ['Freedom Groundnut Oil 1L', 'Oils', 210, 190, 0, 'pcs', 5, 180, '8906035030918', 'food/890/603/503/0918/front_en.12'],
  ['Maggi Masala Noodles', 'Snacks', 14, 11.5, 90, 'pcs', 5, 120, '8901058851298', 'food/890/105/885/1298/front_en.31'],
  ["Lay's Classic Salted", 'Snacks', 20, 16, 48, 'pcs', 5, 45, '0721688299479', 'food/072/168/829/9479/front_en.3'],
  ['Parle-G Biscuits', 'Snacks', 10, 8.4, 120, 'pcs', 5, 150, '8901719101038', 'food/890/171/910/1038/front_en.20'],
  ['Britannia Good Day 250g', 'Snacks', 50, 42, 30, 'pcs', 5, 140, '8901063093294', 'food/890/106/309/3294/front_en.7'],
  ['Haldiram Bhujia 200g', 'Snacks', 60, 50, 22, 'pcs', 5, 90, '8904004400038', 'food/890/400/440/0038/front_en.12'],
  ['Tata Tea Premium 250g', 'Drinks', 140, 122, 18, 'pcs', 5, 300, '8901052005208', 'food/890/105/200/5208/front_en.3'],
  ['Bru Instant Coffee', 'Drinks', 10, 8, 70, 'pcs', 5, 210, '8909106013919', 'food/890/910/601/3919/front_en.7'],
  ['Lux Soap', 'Home', 42, 35, 40, 'pcs', 5, 0, '8901030539749', 'beauty/890/103/053/9749/front_en.10'],
  ['Dettol Soap', 'Home', 45, 38, 26, 'pcs', 5, 0, '50158980', 'beauty/000/005/015/8980/front_en.3'],
  ['Surf Excel Quick Wash 1kg', 'Home', 218, 190, 12, 'pcs', 18, 0, '8909106006478', 'products/890/910/600/6478/front_en.7'],
  ['Colgate Toothpaste', 'Home', 65, 54, 3, 'pcs', 5, 400, '6281001112013', 'beauty/628/100/111/2013/front_en.5'],
];
async function copy(url) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'QuickBill/2.0' }, signal: AbortSignal.timeout(15_000) });
    const type = res.headers.get('content-type');
    if (!res.ok || !['image/jpeg', 'image/png'].includes(type)) return '';
    const data = `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
    if (data.length <= 150_000) return data; // The most the app takes.
    return url.includes('/330px-') ? copy(url.replace('/330px-', '/250px-')) : '';
  } catch { return ''; }
}
function photo(path) {
  if (!path) return '';
  const [kind, ...rest] = path.split('/');
  return copy(`https://images.open${kind}facts.org/images/products/${rest.join('/')}.400.jpg`);
}
let seed = 11;
const random = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
async function grocery() {
  const [shop] = await db.query(`INSERT INTO shops (business_type, name, address, phone, gstin, upi_id) VALUES ('grocery', 'Sri Lakshmi Stores (demo)', 'Main Road, Hyderabad', '9000000000', '36ABCDE1234F1Z5', 'demo@upi') RETURNING id`);
  await db.query(`INSERT INTO users (shop_id, name, email, password_hash, role) VALUES ($1, 'Demo owner', $2, $3, 'owner')`, [shop.id, EMAIL, await hashPassword(password)]);
  await post('/auth/login', { email: EMAIL, password });
  const products = [];
  const photos = await Promise.all(goods.map((g) => photo(g[9])));
  for (const [i, [name, category, price, costPrice, stock, unit, gstRate, expiry, barcode]] of goods.entries()) {
    const { product } = await post('/products', { name, category, price, costPrice, stock: stock + 400, unit, gstRate, expiryDate: expiry ? inDays(expiry) : null, barcode, minStock: 5, imageUrl: photos[i], imageCredit: photos[i] ? 'Open Food Facts, CC BY-SA' : '' });
    products.push({ ...product, wanted: stock });
  }
  const people = [];
  for (const [name, phone] of [['Anitha', '9000000001'], ['Ramesh', '9000000002'], ['Farida', '9000000003']]) people.push((await post('/customers', { name, phone })).customer);

  for (let back = 20; back >= 0; back -= 1) {
    for (let n = 3 + random(6); n > 0; n -= 1) {
      const chosen = new Map();
      for (let k = 1 + random(4); k > 0; k -= 1) { const p = products[random(products.length)]; if (p.wanted) chosen.set(p, 1 + random(3)); }
      if (!chosen.size) continue;
      const items = [...chosen].map(([p, quantity]) => ({ productId: p.id, name: p.name, price: p.price, gstRate: p.gstRate, quantity }));
      const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
      const method = ['cash', 'cash', 'upi', 'upi', 'upi', 'card', 'credit'][random(7)];
      await post('/sales', { clientId: randomUUID(), items, offline: true, rules: { chargeGst: true, pricesIncludeTax: true, roundToRupee: true }, expectedTotal: Math.round(total), discount: 0,
        payments: [{ method, amount: Math.round(total) }], customerId: method === 'credit' ? people[random(3)].id : null, createdAt: new Date(Date.now() - back * 86_400_000 - random(18_000_000)).toISOString() });
    }
  }
  for (const p of products) await db.query('UPDATE products SET stock_quantity = $2 WHERE id = $1', [p.id, p.wanted]);
  await post('/expenses', { title: 'Shop rent', amount: 1500, category: 'Rent' });
}

/** Another example business: its goods, two weeks of bills, and what is open right now. */
async function example({ shopName, email, businessType, details, items, bills, open = [] }) {
  if (!await missing('users', email)) return;
  await post('/auth/register', { shopName, name: 'Demo owner', email, password, businessType });
  const { shop: mine } = await (await fetch(`http://127.0.0.1:${server.address().port}/api/auth/me`, { headers: { cookie } })).json();
  await post('/shop', { ...mine, ...details }, 'PUT');
  const made = [];
  const pictures = await Promise.all(items.map(({ picture }) => (picture ? copy(`https://thumb.wikimedia.org/wikipedia/commons/thumb/${picture[0]}`) : '')));
  for (const [i, { picture, stock = null, ...item }] of items.entries()) {
    made.push((await post('/products', { gstRate: 5, ...item, trackStock: stock !== null, stock: stock === null ? 0 : stock + 400, minStock: stock === null ? 0 : 5, imageUrl: pictures[i], imageCredit: pictures[i] ? picture[1] : '' })).product);
  }
  for (let back = 13; back >= 0; back -= 1) {
    for (let n = bills + random(5); n > 0; n -= 1) {
      const chosen = new Map();
      for (let k = 1 + random(3); k > 0; k -= 1) chosen.set(made[random(made.length)], 1 + random(businessType === 'restaurant' ? 3 : 1));
      const lines = [...chosen].map(([p, quantity]) => ({ productId: p.id, name: p.name, price: p.price, gstRate: p.gstRate, quantity }));
      const total = lines.reduce((sum, i) => sum + i.price * i.quantity, 0);
      await post('/sales', { clientId: randomUUID(), items: lines, offline: true, rules: { chargeGst: true, pricesIncludeTax: true, roundToRupee: true }, expectedTotal: total, discount: 0,
        orderLabel: businessType === 'restaurant' ? `Table ${1 + random(10)}` : '', payments: [{ method: ['cash', 'upi', 'upi', 'card'][random(4)], amount: total }], createdAt: new Date(Date.now() - back * 86_400_000 - random(18_000_000)).toISOString() });
    }
  }
  for (const [kind, label, lines] of open) {
    await post(`/open-bills/${randomUUID()}`, { kind, label, change: randomUUID(), lines: lines.map(([i, quantity, sent, note]) => ({ productId: made[i].id, quantity, sent, note })) }, 'PUT');
  }
  for (const [i, { stock }] of items.entries()) if (stock != null) await db.query('UPDATE products SET stock_quantity = $2 WHERE id = $1', [made[i].id, stock]);
  added.push(shopName);
  const lost = items.filter((item, i) => item.picture && !pictures[i]);
  if (lost.length) console.log(`${shopName}: no photo for ${lost.map((item) => item.name).join(', ')}. They get a drawing.`);
}
// Photos from Wikimedia Commons, each with its author and licence.
const menu = [
  { name: 'Masala Dosa', category: 'Breakfast', price: 80, costPrice: 28, unit: 'plate', picture: ['b/ba/Masala_Dosa_2023.jpg/330px-Masala_Dosa_2023.jpg', 'Yakshitha, CC BY-SA 4.0'] },
  { name: 'Idli Sambar', category: 'Breakfast', price: 50, costPrice: 16, unit: 'plate', picture: ['1/11/Idli_Sambar.JPG/330px-Idli_Sambar.JPG', 'Soumya dey, CC BY-SA 3.0'] },
  { name: 'Medu Vada', category: 'Breakfast', price: 55, costPrice: 18, unit: 'plate', picture: ['1/1b/Medu_Vada.JPG/330px-Medu_Vada.JPG', 'Lubnakarim06, CC BY-SA 4.0'] },
  { name: 'Samosa', category: 'Snacks', price: 25, costPrice: 9, unit: 'pcs', picture: ['c/c4/Samosas%2C_snack_food_at_Wikipedia%27s_16th_Birthday_celebration_in_Chittagong_%2801%29.jpg/330px-Samosas%2C_snack_food_at_Wikipedia%27s_16th_Birthday_celebration_in_Chittagong_%2801%29.jpg', 'Moheen Reeyad, CC BY-SA 4.0'] },
  { name: 'Chicken Manchurian', category: 'Snacks', price: 190, costPrice: 85, unit: 'plate', picture: ['b/bb/Chicken_Manchurian_%28Hyderabad_Style%29_%2811960049916%29.jpg/330px-Chicken_Manchurian_%28Hyderabad_Style%29_%2811960049916%29.jpg', 'Abhinaba Basu, CC BY 2.0'] },
  { name: 'Tandoori Chicken', category: 'Starters', price: 290, costPrice: 140, unit: 'half', picture: ['e/e1/Chickentandoori.jpg/330px-Chickentandoori.jpg', 'kspoddar, CC BY-SA 2.0'] },
  { name: 'Hyderabadi Chicken Biryani', category: 'Main course', price: 260, costPrice: 115, unit: 'plate', picture: ['7/7c/Hyderabadi_Chicken_Biryani.jpg/330px-Hyderabadi_Chicken_Biryani.jpg', 'Garrett Ziegler, CC BY 2.0'] },
  { name: 'Butter Chicken', category: 'Main course', price: 280, costPrice: 125, unit: 'bowl', picture: ['4/41/Butter_Chicken_%26_Butter_Naan_-_Home_-_Chandigarh_-_India_-_0006.jpg/330px-Butter_Chicken_%26_Butter_Naan_-_Home_-_Chandigarh_-_India_-_0006.jpg', 'Yuvraj Singh 97, CC BY-SA 4.0'] },
  { name: 'Paneer Butter Masala', category: 'Main course', price: 220, costPrice: 90, unit: 'bowl', picture: ['5/5c/Paneer_Makhani_Veggie.jpeg/330px-Paneer_Makhani_Veggie.jpeg', 'Charvi Kakwani, CC BY-SA 4.0'] },
  { name: 'Seafood Fried Rice', category: 'Main course', price: 210, costPrice: 85, unit: 'plate', picture: ['c/c3/Koh_Mak%2C_Thailand%2C_Fried_rice_with_seafood%2C_Thai_fried_rice.jpg/330px-Koh_Mak%2C_Thailand%2C_Fried_rice_with_seafood%2C_Thai_fried_rice.jpg', 'Vyacheslav Argenberg, CC BY 4.0'] },
  { name: 'Butter Naan', category: 'Breads', price: 45, costPrice: 12, unit: 'pcs', picture: ['4/4e/Annapurna_Naan.jpg/330px-Annapurna_Naan.jpg', 'snowpea&bokchoi, CC BY 2.0'] },
  { name: 'Chapati', category: 'Breads', price: 20, costPrice: 6, unit: 'pcs', picture: ['f/fe/2_Chapati_warm_and_ready_to_be_eaten.jpg/330px-2_Chapati_warm_and_ready_to_be_eaten.jpg', 'KittyKaht, CC BY-SA 2.0'] },
  { name: 'Gulab Jamun', category: 'Sweets', price: 60, costPrice: 20, unit: 'plate', picture: ['c/c1/Gulab-jamun-wallpaper-1.jpg/330px-Gulab-jamun-wallpaper-1.jpg', 'Sapra5379, CC BY-SA 4.0'] },
  { name: 'Masala Chai', category: 'Drinks', price: 20, costPrice: 6, unit: 'cup', picture: ['8/89/Chai_In_Sakora.jpg/330px-Chai_In_Sakora.jpg', 'Dadhichbittu007, CC BY-SA 4.0'] },
  { name: 'Filter Coffee', category: 'Drinks', price: 30, costPrice: 9, unit: 'cup', picture: ['5/51/Filter_kaapi.JPG/330px-Filter_kaapi.JPG', 'Vallari.a, CC BY-SA 4.0'] },
  { name: 'Lassi', category: 'Drinks', price: 70, costPrice: 24, unit: 'glass', picture: ['f/f1/Salt_lassi.jpg/330px-Salt_lassi.jpg', 'Raksanand, CC BY-SA 4.0'] },
];
const treatments = [
  { name: 'Haircut', category: 'Hair', price: 200, costPrice: 0, unit: 'visit' },
  { name: 'Hair Colour', category: 'Hair', price: 900, costPrice: 320, unit: 'visit' },
  { name: 'Beard Trim', category: 'Hair', price: 100, costPrice: 0, unit: 'visit' },
  { name: 'Facial', category: 'Skin', price: 700, costPrice: 180, unit: 'visit' },
  { name: 'Threading', category: 'Skin', price: 50, costPrice: 0, unit: 'visit' },
  { name: 'Manicure', category: 'Hands and feet', price: 400, costPrice: 70, unit: 'visit' },
  { name: 'Pedicure', category: 'Hands and feet', price: 500, costPrice: 90, unit: 'visit', picture: ['9/98/Pedicure_1.jpg/330px-Pedicure_1.jpg', 'Stoive, CC BY-SA 3.0'] },
  { name: 'Mehndi', category: 'Bridal', price: 1200, costPrice: 150, unit: 'visit', picture: ['2/28/Mehandi_1_%2829%29_23.jpg/330px-Mehandi_1_%2829%29_23.jpg', 'AmanAgrahari01, CC BY-SA 4.0'] },
  { name: 'Head Massage', category: 'Spa', price: 300, costPrice: 30, unit: 'visit', picture: ['c/ca/Spa_Picture_2.jpg/330px-Spa_Picture_2.jpg', 'IQP, CC BY-SA 3.0'] },
];
const added = [];
if (await missing('users', EMAIL)) { await grocery(); added.push('Sri Lakshmi Stores (demo)'); }
await example({ shopName: 'Spice Garden (demo)', email: 'restaurant@example.com', businessType: 'restaurant', items: menu, bills: 6,
  details: { address: 'Lake View Road, Hyderabad', phone: '9000000010', gstin: '36ABCDE1234F1Z5', upiId: 'demo@upi', tables: '1-8, Roof 1-4' },
  open: [['table', '2', [[6, 2, 2, 'Less spicy'], [10, 4, 4], [15, 2, 0]]], ['table', '5', [[0, 2, 2], [14, 2, 2]]], ['table', 'Roof 1', [[7, 1, 0], [11, 6, 0]]], ['takeaway', '1', [[3, 6, 6]]]] });
await example({ shopName: 'Style Studio (demo)', email: 'salon@example.com', businessType: 'salon', items: treatments, bills: 3, details: { address: 'High Street, Hyderabad', phone: '9000000020', gstin: '36ABCDE1234F1Z5', upiId: 'demo@upi' } });
for (const { items, ...more } of SHOPS) {
  await example({ ...more, items: items.map(([name, category, price, costPrice, unit, gstRate, stock, photoPath, credit, expires]) => ({
    name, category, price, costPrice, unit, gstRate, stock, expiryDate: expires ? inDays(expires) : null, picture: photoPath && [photoPath, credit] })) });
}

// Cashiers see less than owners: no costs, reports or settings.
for (const [owner, name, email] of [[EMAIL, 'Demo cashier', 'cashier@example.com'], ['restaurant@example.com', 'Demo waiter', 'waiter@example.com']]) {
  if (!await missing('users', email)) continue;
  await post('/auth/login', { email: owner, password });
  await post('/shop/staff', { name, email, password });
  added.push(name);
}

// The examples never run out. A made-up address shows how paying for a plan looks.
if (added.length) await db.query("UPDATE shops SET plan = 'free', paid_until = NULL WHERE id IN (SELECT shop_id FROM users WHERE email LIKE '%@example.com')");
await db.query("UPDATE app_settings SET pay_upi = 'demo@upi' WHERE pay_upi = ''");

// And somebody who looks after all of them.
const adminPassword = 'demo-admin-2026';
if (await missing('admins', 'admin@example.com')) await db.query('INSERT INTO admins (email, password_hash) VALUES ($1, $2)', ['admin@example.com', await hashPassword(adminPassword)]);
server.closeAllConnections();
server.close();
await db.close();
console.log(`${added.length ? `Added: ${added.join(', ')}` : 'All the examples are already there.'}

Example shops, all with the password ${password}
  Grocery:     ${EMAIL}
  Restaurant:  restaurant@example.com
  Medical:     medical@example.com
  Clothes:     clothes@example.com
  Electronics: electronics@example.com
  Salon:       salon@example.com
  Repairs:     repairs@example.com
  Gifts:       gifts@example.com
  Cashiers:    cashier@example.com (grocery), waiter@example.com (restaurant)
Admin portal (/admin)
  Email:    admin@example.com
  Password: ${adminPassword}`);
