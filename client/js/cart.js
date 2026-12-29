// The bill on the screen: the counter's own bill, or one of the open bills (a table, a takeaway, a bill put aside).
// It survives a reload, and prices always come from the product list.
import { computeBill } from './bill.js';
import { changedOpen, closeOpen, loadOpen, openBill, paidOpen, rename, startOpen, tableBill, watchOpen } from './open-bills.js';
import { off, on, state } from './store.js';

const empty = () => ({ clientId: crypto.randomUUID(), lines: [], discount: 0, customerId: null });
let counter = empty();
let cart = counter;
const listeners = new Set();
const key = (name) => `${name}:${state.shop.id}:${state.user.id}`;
const tell = () => listeners.forEach((fn) => fn());

function keep() {
  localStorage.setItem(key('qb_bill'), JSON.stringify(counter));
  localStorage.setItem(key('qb_at'), cart === counter ? '' : cart.clientId);
}
function changed() {
  keep();
  if (cart === counter) tell();
  else changedOpen(cart); // Tells everybody itself.
}
watchOpen(() => {
  // Paid or closed on another device: back to the counter.
  if (cart !== counter && openBill(cart.clientId) !== cart) { cart = counter; keep(); listeners.forEach((fn) => fn('closed')); } else tell();
});
export function watchCart(fn) {
  listeners.add(fn);
  on('products', fn);
  return () => { listeners.delete(fn); off('products', fn); };
}
export function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(key('qb_bill')));
    counter = saved?.clientId && Array.isArray(saved.lines) ? { ...empty(), ...saved } : empty();
  } catch {
    counter = empty();
  }
  loadOpen();
  cart = openBill(localStorage.getItem(key('qb_at'))) || counter;
}

// --- Which bill ---
/** Null for the counter's own bill. */
export const order = () => (cart === counter ? null : { kind: cart.kind, label: cart.label, version: cart.version, by: cart.by });
export const counterLines = () => counter.lines.length;
function show(bill) {
  // A table that was only looked at does not stay open.
  if (cart !== counter && cart !== bill && !cart.lines.length) { const left = cart; cart = bill; closeOpen(left); }
  cart = bill;
  keep();
  tell();
}
export const toCounter = () => show(counter);
export const openOrder = (bill) => show(bill);
export const openTable = (label) => show(tableBill(label) || startOpen('table', label));
export const newOrder = (kind, label) => show(startOpen(kind, label));
/** Puts the counter's bill aside, so the next customer can be served. */
export function hold(label, kind = 'held') {
  const { lines: was, discount: less, customerId } = counter;
  counter = empty();
  cart = counter;
  startOpen(kind, label, { lines: was, discount: less, customerId });
  keep();
  tell();
}
export const move = (label) => { rename(cart, label); };
/** After the payment. */
export function done(id) {
  if (counter.clientId === id) counter = empty();
  cart = counter;
  paidOpen(id);
  keep();
  tell();
}

// --- What is on it ---
export const customer = () => state.customers.find((c) => c.id === cart.customerId) || null;
export const discount = () => cart.discount;
export const clientId = () => cart.clientId;
const known = (list) => list.flatMap((line) => {
  const product = state.products.find((p) => p.id === line.productId);
  return product ? [{ ...line, product }] : [];
});
export const linesOf = (bill) => known(bill.lines).filter((l) => l.quantity > 0);
export const lines = () => linesOf(cart);
export const inBill = (productId) => cart.lines.find((l) => l.productId === productId)?.quantity || 0;

const clean = (n) => Math.min(99_999, Math.max(0, Number(Number(n).toFixed(3)) || 0));
export function setQuantity(productId, quantity) {
  const n = clean(quantity);
  const line = cart.lines.find((l) => l.productId === productId);
  // What the kitchen already has stays on the list until it hears that it is cancelled.
  if (!n && !line?.sent) cart.lines = cart.lines.filter((l) => l !== line);
  else if (line) line.quantity = n;
  else cart.lines.push({ productId, quantity: n });
  changed();
}
export const add = (productId, n = 1) => setQuantity(productId, inBill(productId) + n);
export function setNote(productId, note) {
  const line = cart.lines.find((l) => l.productId === productId);
  if (line) { line.note = note.trim().slice(0, 80); changed(); }
}
export function setDiscount(n) { cart.discount = Math.max(0, Number(Number(n).toFixed(2)) || 0); changed(); }
export function setCustomer(id) { cart.customerId = id; changed(); }
/** Empties the counter's bill and gives back a way to undo that. */
export function clearCart() {
  const before = counter;
  counter = empty();
  cart = counter;
  changed();
  return () => { counter = before; cart = counter; changed(); };
}
export function closeOrder() {
  const bill = cart;
  cart = counter;
  closeOpen(bill);
  keep();
}

// --- The kitchen ---
/** What the kitchen has not heard yet. A minus means cancelled. */
export const forKitchen = () => known(cart.lines).map((l) => ({ ...l, quantity: clean(l.quantity) - (l.sent || 0) }))
  .map((l) => ({ ...l, quantity: Number(l.quantity.toFixed(3)) })).filter((l) => l.quantity);
export function kitchenKnows(told) {
  for (const { productId, quantity } of told) {
    const line = cart.lines.find((l) => l.productId === productId);
    if (line) line.sent = clean((line.sent || 0) + quantity);
  }
  cart.lines = cart.lines.filter((l) => l.quantity || l.sent);
  changed();
}

// --- What it costs ---
export const rules = () => ({ chargeGst: Boolean(state.shop.gstin), pricesIncludeTax: state.shop.pricesIncludeTax, roundToRupee: state.shop.roundToRupee });
export function totalOf(bill) {
  const items = linesOf(bill).map(({ product, quantity }) => ({ price: product.price, gstRate: product.gstRate, quantity }));
  const most = items.reduce((sum, i) => sum + Math.round(i.price * 100 * i.quantity), 0) / 100;
  return computeBill({ items, discount: Math.min(bill.discount, most), ...rules() });
}
export const total = () => totalOf(cart);
