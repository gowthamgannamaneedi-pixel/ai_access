// What the app knows, plus the copy it keeps on the device for working offline.
import { api } from './api.js';

export const state = { user: null, shop: null, products: [], customers: [], pending: [], online: navigator.onLine };
export const isOwner = () => state.user?.role === 'owner';

const events = new EventTarget();
export const on = (name, fn) => events.addEventListener(name, fn);
export const off = (name, fn) => events.removeEventListener(name, fn);
const emit = (name, detail) => events.dispatchEvent(new CustomEvent(name, { detail }));

// --- IndexedDB, in as few lines as it takes ---
let opened;
const database = () => (opened ??= new Promise((resolve, reject) => {
  const req = indexedDB.open('quickbill', 1);
  req.onupgradeneeded = () => {
    req.result.createObjectStore('cache');
    req.result.createObjectStore('pending', { keyPath: 'clientId' });
  };
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
}));
async function idb(store, mode, run) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = run(tx.objectStore(store));
    // Only "complete" means it is really on the disk.
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
const remember = (key, value) => idb('cache', 'readwrite', (s) => s.put(value, key)).catch(() => {});
const recall = (key) => idb('cache', 'readonly', (s) => s.get(key)).catch(() => undefined);
const cacheKey = (name) => `${name}:${state.shop.id}:${state.user.id}`;

function setOnline(online) {
  if (state.online === online) return;
  state.online = online;
  emit('status');
}

/** Every request goes through here, so the app always knows whether the server answers. */
export async function call(method, path, body) {
  try {
    const data = await api(method, path, body);
    setOnline(true);
    return data;
  } catch (err) {
    setOnline(!err.offline);
    throw err;
  }
}

// --- Session ---
async function begin({ user, shop }) {
  Object.assign(state, { user, shop });
  await remember('session', { user, shop });
  await loadPending();
}
export async function restoreSession() {
  try {
    await begin(await call('GET', '/auth/me'));
  } catch (err) {
    const saved = err.offline && (await recall('session'));
    if (!saved) return false;
    Object.assign(state, saved);
    await loadPending();
  }
  return true;
}
export const signIn = async (path, fields) => begin(await call('POST', path, fields));
export async function setShop(shop) {
  state.shop = shop;
  await remember('session', { user: state.user, shop });
}
export async function forgetSession() {
  // Bills waiting to be sent stay on the device. Everything else goes.
  await idb('cache', 'readwrite', (s) => s.clear()).catch(() => {});
  await globalThis.caches?.delete('qb-photos').catch(() => {});
  Object.assign(state, { user: null, shop: null, products: [], customers: [], pending: [] });
}

// --- Products and customers ---
function withoutPending(products) {
  const sold = new Map();
  for (const sale of state.pending) for (const i of sale.items) sold.set(i.productId, (sold.get(i.productId) || 0) + i.quantity);
  return products.map((p) => (sold.has(p.id) ? { ...p, stock: Number((p.stock - sold.get(p.id)).toFixed(3)) } : p));
}
async function refresh(name) {
  const { user } = state;
  let list;
  try {
    list = (await call('GET', `/${name}`))[name];
    if (state.user !== user) return;
    remember(cacheKey(name), list);
  } catch (err) {
    if (!err.offline || !state.user) throw err;
    if (state[name].length) return;
    list = (await recall(cacheKey(name))) || [];
  }
  state[name] = name === 'products' ? withoutPending(list) : list;
  emit(name);
}
export const refreshProducts = () => refresh('products');
export const refreshCustomers = () => refresh('customers');
export function putLocal(name, item) {
  const i = state[name].findIndex((x) => x.id === item.id);
  if (i < 0) state[name] = [...state[name], item];
  else state[name] = state[name].with(i, item);
  emit(name);
}
export function dropLocal(name, id) {
  state[name] = state[name].filter((x) => x.id !== id);
  emit(name);
}
function takeStock(items) {
  const sold = new Map(items.map((i) => [i.productId, i.quantity]));
  state.products = state.products.map((p) => (sold.has(p.id) ? { ...p, stock: Number((p.stock - sold.get(p.id)).toFixed(3)) } : p));
  emit('products');
}

// --- Bills ---
async function loadPending() {
  const all = await idb('pending', 'readonly', (s) => s.getAll()).catch(() => []);
  state.pending = all.filter((s) => s.shopId === state.shop?.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  emit('status');
}

/**
 * Sends a bill. Only when the server cannot be reached is it kept for later; when the
 * server says no, the caller hears about it. The clientId means a bill that did arrive,
 * but whose answer got lost, is never made twice.
 */
export async function sendSale(request, offlineCopy) {
  try {
    const { sale } = await call('POST', '/sales', request);
    takeStock(request.items);
    if (request.payments.some((p) => p.method === 'credit')) refreshCustomers().catch(() => {});
    return sale;
  } catch (err) {
    if (!err.offline) throw err;
    const saved = { ...request, ...offlineCopy, offline: true, shopId: state.shop.id };
    await idb('pending', 'readwrite', (s) => s.put(saved));
    takeStock(request.items);
    await loadPending();
    return saved.view;
  }
}

export async function syncSales() {
  if (!state.user || !state.pending.length) return;
  const run = async () => {
    let sent = 0;
    await loadPending(); // Another tab may have sent some already.
    for (const { shopId, view, error, ...sale } of state.pending) {
      try {
        await call('POST', '/sales', sale);
        await idb('pending', 'readwrite', (s) => s.delete(sale.clientId));
        sent += 1;
      } catch (err) {
        if (err.offline || err.status === 401 || err.status >= 500) break;
        await idb('pending', 'readwrite', (s) => s.put({ ...sale, shopId, view, error: err.message }));
      }
    }
    if (!state.user) return;
    await loadPending();
    if (sent) {
      emit('sent', sent);
      await Promise.allSettled([refreshProducts(), refreshCustomers()]);
    }
  };
  if (navigator.locks) await navigator.locks.request('qb-sync', { ifAvailable: true }, (lock) => lock && run());
  else await run();
}
