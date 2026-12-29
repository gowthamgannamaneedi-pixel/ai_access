// What differs between kinds of business. Shared by the browser and the server.
const UNITS = ['pcs', 'kg', 'g', 'L', 'ml', 'pack', 'box', 'bottle', 'dozen', 'm'];
const kind = (picture, { units = [], ...more } = {}) => ({ picture, items: 'nav_products', add: 'add_product', stock: true, tables: false, packaged: false, ...more, units: [...new Set(['pcs', ...units, ...UNITS])] });

/** stock: new items are counted. tables: works with tables and a kitchen. packaged: most goods have a barcode. */
export const BUSINESS = {
  grocery: kind('sack', { packaged: true }),
  restaurant: kind('dish', { units: ['plate', 'half', 'bowl', 'cup', 'glass'], items: 'items_menu', add: 'add_item', stock: false, tables: true }),
  pharmacy: kind('medicine', { units: ['strip', 'tablet', 'bottle', 'tube'], packaged: true }),
  clothing: kind('shirt', { units: ['pair', 'set', 'm'] }),
  electronics: kind('plug', { units: ['set', 'pair', 'm', 'roll'] }),
  salon: kind('scissors', { units: ['visit', 'hour'], items: 'items_services', add: 'add_item', stock: false }),
  services: kind('tool', { units: ['job', 'hour', 'day', 'visit'], items: 'items_services', add: 'add_item', stock: false }),
  other: kind('bag'),
};
export const businessOf = (shop) => BUSINESS[shop?.businessType] || BUSINESS.other;

/** "1-4, G1-G2, Roof" → ['1', '2', '3', '4', 'G1', 'G2', 'Roof'] */
export function tableNames(text = '') {
  const names = text.split(',').map((s) => s.trim()).filter(Boolean).flatMap((part) => {
    const [, a, from, b, to] = /^([^\d-]*)(\d{1,3})\s*-\s*([^\d-]*)(\d{1,3})$/.exec(part) || [];
    if (!to || (b && b !== a) || Number(to) < Number(from)) return [part];
    return Array.from({ length: to - from + 1 }, (_, i) => `${a}${Number(from) + i}`);
  });
  return [...new Set(names)].slice(0, 300);
}

/**
 * Two people changed the same open bill. `base` is what my device last had in common with the server.
 * My changes are put on top of theirs, so a dish added on either device stays.
 */
export function mergeBills(base, mine, theirs) {
  const empty = { lines: [], discount: 0, customerId: null };
  const [b, m, o] = [base || empty, mine, theirs];
  const find = (bill, id) => bill.lines.find((l) => l.productId === id) || { quantity: 0, sent: 0, note: '' };
  const plus = (id, key) => Math.max(0, Number(((find(o, id)[key] || 0) + (find(m, id)[key] || 0) - (find(b, id)[key] || 0)).toFixed(3)));
  const lines = [...new Set([...o.lines, ...m.lines].map((l) => l.productId))].map((productId) => {
    const note = (bill) => find(bill, productId).note || '';
    return { productId, quantity: plus(productId, 'quantity'), sent: plus(productId, 'sent'), note: note(m) !== note(b) ? note(m) : note(o) };
  }).filter((l) => l.quantity > 0 || l.sent > 0);
  const pick = (key) => (m[key] !== b[key] ? m[key] : o[key]);
  return { lines, discount: pick('discount'), customerId: pick('customerId') };
}
