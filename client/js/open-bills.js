// Bills that are not paid yet: tables, takeaways, bills put aside. Kept on this device and in step with the shop's other devices.
import { mergeBills } from './business.js';
import { call, state } from './store.js';

let bills = new Map();
const closed = new Set(); // Paid or closed here. An answer that was already on its way must not bring them back.
const listeners = new Set();
let timer = 0;

const key = () => `qb_open:${state.shop.id}:${state.user.id}`;
const bodyOf = (b) => ({ lines: b.lines.map((l) => ({ productId: l.productId, quantity: l.quantity, sent: l.sent || 0, note: l.note || '' })), discount: b.discount || 0, customerId: b.customerId || null });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const nothing = () => ({ lines: [], discount: 0, customerId: null });

function save() {
  if (state.user) localStorage.setItem(key(), JSON.stringify([...bills.values()]));
  listeners.forEach((fn) => fn());
}
export function watchOpen(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function loadOpen() {
  closed.clear();
  try { bills = new Map(JSON.parse(localStorage.getItem(key())).map((b) => [b.clientId, b])); } catch { bills = new Map(); }
}
export const openBill = (id) => { const b = bills.get(id); return b && !b.gone ? b : undefined; };
export const openBills = () => [...bills.values()].filter((b) => !b.gone);
export const tableBill = (label) => openBills().find((b) => b.kind === 'table' && b.label === label);

const soon = () => { clearTimeout(timer); timer = setTimeout(() => syncOpen().catch(() => {}), 600); };
export function changedOpen(bill) { bill.dirty = true; save(); soon(); }

export function startOpen(kind, label, body = nothing()) {
  const bill = { clientId: crypto.randomUUID(), kind, label, ...body, version: 0, base: null, tried: [], createdAt: new Date().toISOString(), by: state.user.name };
  bills.set(bill.clientId, bill);
  if (bill.lines.length) changedOpen(bill);
  else save();
  return bill;
}
export function rename(bill, label) { bill.label = label; changedOpen(bill); }
/** Closes a bill without a payment. */
export function closeOpen(bill) {
  closed.add(bill.clientId);
  if (bill.version || bill.tried.length) { bill.gone = true; changedOpen(bill); } else { bills.delete(bill.clientId); save(); }
}
/** The bill was paid. The server has closed it, or will when the offline bill arrives. */
export function paidOpen(id) {
  closed.add(id);
  bills.delete(id);
  save();
}

/** Puts what I changed on top of what the server has now. */
function settle(bill, theirs) {
  // If one of my saves did arrive and only its answer got lost, that save is what we have in common.
  const arrived = bill.tried.findLast((x) => theirs.changes.includes(x.change));
  const his = bodyOf(theirs);
  const moved = bill.savedLabel !== undefined && bill.label !== bill.savedLabel && bill.label !== theirs.label;
  Object.assign(bill, mergeBills(arrived ? arrived.body : bill.base, bodyOf(bill), his), { version: theirs.version, base: his, tried: [], savedLabel: theirs.label, by: theirs.by, createdAt: theirs.createdAt });
  if (!moved) bill.label = theirs.label;
  bill.dirty = bill.gone || moved || !same(bodyOf(bill), his);
}
function changeId(bill, id) {
  bills.delete(bill.clientId);
  bill.clientId = id;
  bills.set(id, bill);
}
/** Somebody paid or closed it elsewhere. Anything I had added since starts a bill of its own. */
function closedElsewhere(bill) {
  const rest = mergeBills(bill.base, bodyOf(bill), nothing());
  rest.lines = rest.lines.filter((l) => l.quantity > 0);
  closed.add(bill.clientId);
  if (!rest.lines.length || bill.gone) { bills.delete(bill.clientId); return; }
  Object.assign(bill, rest, { version: 0, base: null, tried: [], savedLabel: undefined, dirty: true });
  changeId(bill, crypto.randomUUID());
}

async function push(bill) {
  if (bill.gone) {
    await call('DELETE', `/open-bills/${bill.clientId}`);
    bills.delete(bill.clientId);
    return;
  }
  const body = bodyOf(bill);
  const { label } = bill;
  const change = crypto.randomUUID();
  bill.tried = [...bill.tried, { change, body }].slice(-10);
  save();
  try {
    const { open } = await call('PUT', `/open-bills/${bill.clientId}`, { kind: bill.kind, label, ...body, change, version: bill.version });
    Object.assign(bill, { version: open.version, base: body, savedLabel: label, tried: [] });
    bill.dirty = Boolean(bill.gone) || bill.label !== label || !same(bodyOf(bill), body);
  } catch (err) {
    if (closed.has(bill.clientId) && !bill.gone) return;
    if (err.code === 'STALE') settle(bill, err.open);
    else if (err.code === 'BILL_CLOSED') closedElsewhere(bill);
    else if (err.code === 'TABLE_TAKEN' && bill.version) bill.label = bill.savedLabel;
    else if (err.code === 'TABLE_TAKEN') {
      // Two devices opened the same table: it becomes one bill with everything on it.
      bills.delete(err.open.id);
      changeId(bill, err.open.id);
      bill.base = null;
      bill.tried = [];
      settle(bill, err.open);
    } else throw err;
  }
}

async function run() {
  const { user } = state;
  if (!user) return;
  const mine = () => state.user === user;
  let failed = false;
  for (let round = 0; round < 5; round += 1) {
    const dirty = [...bills.values()].filter((b) => b.dirty);
    if (!dirty.length || failed) break;
    for (const bill of dirty) {
      try { await push(bill); } catch (err) { if (err.offline || err.status === 401) throw err; failed = true; console.error(err); }
      if (!mine()) return;
    }
  }
  const { open } = await call('GET', '/open-bills');
  if (!mine()) return;
  const waiting = new Set(state.pending.map((s) => s.clientId)); // Paid offline, not sent yet.
  const seen = new Set(open.map((o) => o.id));
  for (const theirs of open) {
    const bill = bills.get(theirs.id);
    if (bill) { if (theirs.version > bill.version) settle(bill, theirs); } else if (!closed.has(theirs.id) && !waiting.has(theirs.id)) {
      const body = bodyOf(theirs);
      bills.set(theirs.id, { clientId: theirs.id, kind: theirs.kind, label: theirs.label, savedLabel: theirs.label, ...body, base: structuredClone(body), version: theirs.version, tried: [], by: theirs.by, createdAt: theirs.createdAt });
    }
  }
  for (const bill of [...bills.values()]) if (bill.version && !bill.dirty && !seen.has(bill.clientId)) bills.delete(bill.clientId);
  save();
  if (!failed && [...bills.values()].some((b) => b.dirty)) soon();
}
// One at a time, so an old list can never undo a newer change.
let chain = Promise.resolve();
export const syncOpen = () => (chain = chain.then(run, run));
